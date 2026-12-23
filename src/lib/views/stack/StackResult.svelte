<!-- 점검한 결과. 내 스택과 공유받은 스택이 같은 화면을 쓰고, 공유받은 것은 고칠 수 없다. -->
<script lang="ts" module>
	import type { StackRow, UnknownRow } from '#lib/stack/report.ts';

	/** 내 스택에서만 할 수 있는 일. 결과를 바꾼 뒤 돌아온다. */
	export type StackActions = {
		pick: (row: StackRow | UnknownRow, version: string) => void;
		remove: (row: StackRow) => void;
		openAdd: () => void;
	};
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { resolve } from '$app/paths';
	import {
		Button,
		EmptyState,
		Icon,
		Notice,
		Panel,
		SectionTitle,
		SegmentedControl,
		Select,
		Toolbar,
		Tooltip,
		type BrandIcon,
		type SegmentOption,
		type SelectOption
	} from '#lib/design/index.ts';
	import { useLocale, useMessages } from '#lib/i18n/index.ts';
	import {
		filterByKind,
		filterByStatus,
		isServer,
		versionsInUse,
		type StackData,
		type StackReport
	} from '#lib/stack/report.ts';
	import { encodeShare } from '#lib/stack/share.ts';
	import { SITE_ORIGIN } from '#lib/site.ts';
	import type { TranslatedTexts } from '#lib/view/localize.ts';
	import type { CheckQuery, QueryPatch } from '#lib/view/query.ts';
	import ShareDialog from './ShareDialog.svelte';
	import StackListDialog from './StackListDialog.svelte';
	import StackTable from './StackTable.svelte';
	import { filesText, verdictOf } from './text.ts';
	import UnknownTable from './UnknownTable.svelte';
	import UnregisteredDialog from './UnregisteredDialog.svelte';

	type Props = {
		title: string;
		report: StackReport;
		data: StackData;
		icons: Record<string, BrandIcon>;
		query: CheckQuery;
		onpatch: (patch: QueryPatch) => void;
		textsOf: (slug: string) => Promise<TranslatedTexts>;
		/** 읽은 파일. 손으로만 넣었거나 공유받은 결과에는 없다. */
		read?: string[];
		/** 다 읽지 못했을 때 그 사정. */
		notes?: string[];
		/** 취약점 데이터를 받지 못한 스택이 있을 때 다시 받는다. */
		onretry: () => void;
		/** 방금 바꾼 스택. */
		fresh?: string;
		/** 없으면 공유받은 결과다. */
		actions?: StackActions;
		attachTitle?: Attachment<HTMLElement>;
	};

	let {
		title,
		report,
		data,
		icons,
		query,
		onpatch,
		textsOf,
		read = [],
		notes = [],
		onretry,
		fresh,
		actions,
		attachTitle
	}: Props = $props();

	const m = useMessages();
	const lang = useLocale();

	const SHOWN_IN_HINT = 30;

	const kind = $derived(query.kind ?? '');
	const status = $derived(query.status ?? '');
	const servers = $derived(filterByKind(report.rows, 'server').length);
	const inKind = $derived(filterByKind(report.rows, kind));
	const rows = $derived(filterByStatus(inKind, status));
	const canPick = $derived(
		Boolean(actions) && report.unknown.some(({ candidates }) => candidates?.length)
	);
	const unavailable = $derived(report.unknown.some(({ reason }) => reason === 'unavailable'));

	const statusOptions = $derived<SegmentOption<typeof status>[]>(
		(
			[
				['', m.common.all],
				['affected', m.check.status.affected],
				['clean', m.check.status.clean]
			] as const
		).map(([value, label]) => {
			const count = filterByStatus(inKind, value).length;
			return { value, label, count, disabled: !count && value !== status };
		})
	);
	const kindOptions: SelectOption<typeof kind>[] = [
		{ value: '', label: m.check.kinds.all },
		{ value: 'server', label: m.check.kinds.server },
		{ value: 'library', label: m.check.kinds.library }
	];

	let notice = $state<Notice>();
	let sharing = $state(false);
	let listing = $state(false);
	let openedId = $state('');
	const opened = $derived(report.rows.find(({ ids }) => ids.includes(openedId)));
	const openedData = $derived.by(() => {
		const found = opened ? data.get(opened.product.slug) : undefined;
		return found === 'failed' ? undefined : found;
	});

	const shareUrl = $derived(
		sharing ? `${SITE_ORIGIN}/${lang}/check#${encodeShare(report)}` : ''
	);

	const usedBy = (slug: string) => versionsInUse(report, slug);

	let root: HTMLElement | undefined;
	const bindRoot: Attachment<HTMLElement> = (element) => {
		root = element;
	};
	const find = (selector: string) => root?.querySelector<HTMLElement>(selector) ?? undefined;
	const focusAt = (element: HTMLElement | undefined) => element?.focus({ preventScroll: true });
	const focusPicker = (id: string) => focusAt(find(`[data-picker="${CSS.escape(id)}"]`));
	const focusAdd = () => focusAt(find('[data-add] button'));

	function chooseKind(next: typeof kind) {
		const left = filterByStatus(filterByKind(report.rows, next), status);
		onpatch({ kind: next, ...(left.length ? {} : { status: '' }) });
	}

	/** 바꾼 줄이 필터에 가려지면 필터를 푼다. */
	function showRow(id: string): StackRow | undefined {
		const row = report.rows.find(({ ids }) => ids.includes(id));
		if (row && !rows.includes(row)) {
			onpatch({ status: '', ...(filterByKind([row], kind).length ? {} : { kind: '' }) });
		}
		return row;
	}

	async function changeVersion(row: StackRow, version: string) {
		const [id] = row.editable?.ids ?? row.ids;
		actions?.pick(row, version);
		await tick();
		const changed = version ? showRow(id) : undefined;
		await tick();
		focusPicker(id);
		notice?.show(
			changed
				? m.check.notices.changed(row.product.name, version, verdictOf(changed, m))
				: m.check.notices.returned(row.product.name)
		);
	}

	/** 줄이 위 표로 옮겨 가면 아래 표가 밀린다. 보던 자리를 지키고 다음에 고를 칸으로 넘어간다. */
	async function fillVersion(row: UnknownRow, version: string) {
		if (!version) return;
		const bottom = find('#unknown')?.getBoundingClientRect().bottom;
		actions?.pick(row, version);
		await tick();
		showRow(row.ids[0]);
		await tick();
		const panel = find('#unknown');
		if (panel && bottom !== undefined) scrollBy(0, panel.getBoundingClientRect().bottom - bottom);
		focusAt(
			find('#unknown select') ?? find('#unknown-title') ?? find('#unknown button') ?? find('h1')
		);
		notice?.show(m.check.notices.moved(row.name, version));
	}

	async function remove(row: StackRow) {
		actions?.remove(row);
		await tick();
		if (status && !filterByStatus(inKind, status).length) onpatch({ status: '' });
		focusAdd();
		notice?.show(m.check.removeItem(row.product.name, row.entry.version));
	}

	function goToUnknown() {
		find('#unknown')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
		focusAt(find('#unknown-title'));
	}
</script>

{#snippet unregistered()}
	{#if report.unregistered.length}
		<Button variant="text" opensDialog onclick={() => (listing = true)}>
			{m.check.unregistered.count(report.unregistered.length)}
		</Button>
	{/if}
{/snippet}

{#snippet units(label: string, value: number)}{label} <b>{m.check.result.units(value)}</b>{/snippet}

<div class="result" {@attach bindRoot}>
	<Panel>
		<div class="heading">
			<div>
				<h1 tabindex="-1" {@attach attachTitle}>{title}</h1>
				<p class="facts">
					{#if !actions}<span>{m.check.result.sharedLead}</span>{/if}
					<span>{@render units(m.check.kinds.server, servers)}</span>
					<span>
						{#if read.length}
							<Tooltip text={m.check.result.directOnly}>
								{@render units(m.check.kinds.library, report.rows.length - servers)}
							</Tooltip>
						{:else}
							{@render units(m.check.kinds.library, report.rows.length - servers)}
						{/if}
					</span>
					{#if report.unknown.length}
						<Button variant="text" onclick={goToUnknown}>
							{m.check.unknown.count(report.unknown.length)}
						</Button>
					{/if}
					{@render unregistered()}
					{#if read.length}
						<Tooltip>
							{@render units(m.check.result.filesRead, read.length)}
							{#snippet content()}{filesText(read, m, SHOWN_IN_HINT)}{/snippet}
						</Tooltip>
					{/if}
					<a href={resolve('/[lang=lang]/check', { lang })}>
						{actions ? m.check.result.again : m.check.open}
					</a>
				</p>
				{#each notes as note (note)}<p class="note">{note}</p>{/each}
				{#if unavailable}
					<p class="note">
						{m.check.notes.unavailable}
						<Button variant="text" onclick={onretry}>{m.package.retry}</Button>
					</p>
				{/if}
			</div>
			{#if report.rows.length}
				<button
					type="button"
					class="control share"
					aria-label={m.common.share}
					aria-haspopup="dialog"
					onclick={() => (sharing = true)}
				>
					<Icon name="share" /><span>{m.common.share}</span>
				</button>
			{/if}
		</div>
		<div class="status">
			<SegmentedControl
				label={m.package.status.label}
				options={statusOptions}
				value={status}
				onchange={(next) => onpatch({ status: next })}
			/>
		</div>
	</Panel>

	<Panel>
		<Toolbar title={m.check.stack} count={rows.length}>
			<Select
				label={m.check.kinds.label}
				options={kindOptions}
				value={kind}
				onchange={chooseKind}
			/>
			{#if actions}
				<span data-add>
					<Button opensDialog onclick={actions.openAdd}>{m.check.add}</Button>
				</span>
			{/if}
		</Toolbar>
		{#if rows.length}
			<StackTable
				{rows}
				{icons}
				{fresh}
				{usedBy}
				onopen={(row) => (openedId = row.ids[0])}
				onpick={actions && changeVersion}
				onremove={actions && remove}
			/>
		{:else if report.rows.length}
			<EmptyState message={m.check.noMatch}>
				<Button variant="text" onclick={() => onpatch({ kind: '', status: '' })}>
					{m.check.clearFilters}
				</Button>
			</EmptyState>
		{:else}
			<EmptyState
				message={report.unknown.length || report.unregistered.length
					? m.check.nothingChecked
					: m.check.empty}
			/>
		{/if}
	</Panel>

	{#if report.unknown.length || report.unregistered.length}
		<Panel id="unknown">
			{#if report.unknown.length}
				<div id="unknown-title" tabindex="-1">
					<SectionTitle title={m.check.unknown.title} count={report.unknown.length} />
				</div>
				<p class="lead">
					{m.check.unknown.lead}
					{#if canPick}{m.check.unknown.leadPick}{/if}
				</p>
				<UnknownTable
					rows={report.unknown}
					{icons}
					{usedBy}
					onpick={actions && fillVersion}
				/>
			{/if}
			{#if report.unregistered.length}
				<div class={['folded', { alone: !report.unknown.length }]}>{@render unregistered()}</div>
			{/if}
		</Panel>
	{/if}
</div>

<StackListDialog
	row={opened}
	data={openedData}
	{textsOf}
	onclose={() => (openedId = '')}
/>
<UnregisteredDialog
	open={listing}
	rows={report.unregistered}
	onclose={() => (listing = false)}
/>
<ShareDialog
	open={sharing}
	url={shareUrl}
	onclose={() => (sharing = false)}
	oncopied={() => notice?.show(m.common.copied)}
/>
<Notice bind:this={notice} />

<style>
	.heading {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--space-4);
	}

	h1:focus,
	#unknown-title:focus {
		outline: 0;
	}

	.facts {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-0-5) 18px;
		margin-top: var(--space-1);
		color: var(--color-text-muted);
	}

	.facts b {
		font-weight: var(--font-weight-semibold);
		color: var(--color-text);
	}

	.note {
		margin-top: var(--space-1);
		color: var(--color-text-secondary);
	}

	.share {
		flex: none;
	}

	.status {
		margin-top: var(--space-5);
	}

	/* 표가 판의 바닥까지 닿는다. */
	.result :global(.table-scroll:last-child) {
		margin-bottom: calc(-1 * var(--panel-padding-block));
		border-radius: 0 0 var(--radius-xl) var(--radius-xl);
	}

	.folded:not(.alone) {
		margin-top: var(--space-4);
	}

	.lead {
		margin-top: var(--space-1);
		margin-bottom: var(--space-4);
		color: var(--color-text-muted);
	}

	@media (max-width: 760px) {
		.share span {
			display: none;
		}
	}
</style>
