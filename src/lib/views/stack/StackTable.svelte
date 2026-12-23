<!-- 버전을 아는 스택의 표. 취약점이 있는 줄은 누르면 목록이 열리고, 없는 줄은 제품 화면으로 간다. -->
<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { resolve } from '$app/paths';
	import {
		Button,
		Icon,
		SeverityBadge,
		TableScroll,
		Tooltip,
		type BrandIcon
	} from '#lib/design/index.ts';
	import { useLocale, useMessages } from '#lib/i18n/index.ts';
	import { isAffected, isListed, type ListedRow, type StackRow } from '#lib/stack/report.ts';
	import { patchSearch } from '#lib/view/query.ts';
	import { lineUnit } from '#lib/view/versions.ts';
	import { count, wrappable } from '../cells.svelte';
	import FileList from './FileList.svelte';
	import StackName from './StackName.svelte';
	import { nothingText, sourceText } from './text.ts';
	import VersionPicker from './VersionPicker.svelte';

	type Props = {
		rows: StackRow[];
		icons: Record<string, BrandIcon>;
		/** 표의 이름과 앞 두 열의 머리글. */
		labels?: { table: string; name: string; version: string };
		/** 방금 바꾼 스택. 그 줄을 강조하고 표 안에서 보이는 곳으로 옮긴다. */
		fresh?: string;
		/** 버전을 고칠 수 있는 표에서만 준다. */
		usedBy?: (slug: string) => ReadonlySet<string>;
		onopen: (row: StackRow) => void;
		/** 없으면 고치지 못하는 표다. */
		onpick?: (row: ListedRow, version: string) => void;
		onremove?: (row: ListedRow) => void;
	};

	const m = useMessages();

	let {
		rows,
		icons,
		labels = { table: m.check.tableLabel, name: m.check.stack, version: m.check.columns.version },
		fresh = '',
		usedBy = () => new Set(),
		onopen,
		onpick,
		onremove
	}: Props = $props();

	const lang = useLocale();

	/** 이 줄의 버전은 이미 쓰는 것으로 치지 않는다. 범위로 적힌 줄에서 가장 낮은 버전을 골라 확정할 수 있다. */
	const usedElsewhere = ({ product, version }: ListedRow) =>
		new Set([...usedBy(product.slug)].filter((each) => each !== version));

	const isFresh = (row: StackRow) => Boolean(fresh) && row.ids.includes(fresh);

	const reveal: Attachment<HTMLElement> = (line) => {
		const box = line.closest<HTMLElement>('.table-scroll');
		if (box) box.scrollTop = line.offsetTop - box.clientHeight / 2;
	};

	/** 권장 버전을 적는 줄. 지원이 끝난 줄은 걸린 것이 없어도 옮겨 갈 위 계열을 적는다. */
	const isMoving = ({ entry, vulnerabilities }: ListedRow) =>
		vulnerabilities.length > 0 || Boolean(entry.eol && entry.saferLine);

	/** 좁은 화면에서 버전 아래에 붙이는 짧은 권장 버전. */
	function shortSafe({ entry, modulesAfter }: ListedRow): string {
		const named = (version: string) =>
			modulesAfter ? m.package.withModules(version, modulesAfter) : version;
		if (entry.safe) return m.check.safe.shortSafe(named(entry.safe));
		if (entry.saferLine) return m.check.safe.shortUpper(named(entry.saferLine));
		return m.check.safe.shortNone;
	}

	const openLabel = (row: StackRow) =>
		isListed(row) && !row.vulnerabilities.length
			? m.check.openModules(row.name, row.version, row.modules.length)
			: m.check.openVulnerabilities(row.name, row.version, row.vulnerabilities.length);
</script>

{#snippet orderHint(describedBy: string)}
	<button type="button" class="info" aria-label={m.check.order} aria-describedby={describedBy}>
		<Icon name="info" />
	</button>
{/snippet}

{#snippet kevTag()}<span class="kev">{m.dialog.kev.tag}</span>{/snippet}

{#snippet remove(row: StackRow, place: string)}
	{#if onremove && isListed(row) && row.editable?.origin === 'hand'}
		<span class={place}>
			<Button
				variant="quiet"
				label={m.check.removeItem(row.name, row.version)}
				onclick={(event) => {
					event.stopPropagation();
					onremove(row);
				}}
			>
				{m.check.remove}
			</Button>
		</span>
	{/if}
{/snippet}

{#snippet floor({ ranges }: StackRow)}
	{#if ranges.length}
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (적힌 범위를 보려다 줄이 열리지 않게 막기만 한다) -->
		<span class="subline" onclick={(event) => event.stopPropagation()}>
			<Tooltip text={ranges.join(', ')}>{m.check.floor}</Tooltip>
		</span>
	{/if}
{/snippet}

{#snippet version(row: ListedRow)}
	{#if row.editable && onpick}
		{const { ids, candidates, reset } = $derived(row.editable)}
		{const atFloor = $derived(row.ranges.length > 0)}
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (버전을 고르다가 줄이 열리지 않게 막기만 한다) -->
		<span class="pick" onclick={(event) => event.stopPropagation()}>
			<VersionPicker
				id={ids[0]}
				name={row.name}
				versions={candidates}
				value={atFloor ? '' : row.version}
				used={usedElsewhere(row)}
				initial={atFloor
					? row.version
					: reset && { floor: m.check.floor, unknown: m.check.picker.unknown }[reset]}
				onchange={(next) => onpick(row, next)}
			/>
		</span>
	{:else}
		{row.version}
	{/if}
	{@render floor(row)}
	{#if row.entry.eol}<span class="subline">{m.package.eol.label}</span>{/if}
	{#if isMoving(row)}<span class="subline inline-safe">{shortSafe(row)}</span>{/if}
{/snippet}

{#snippet safe(row: ListedRow)}
	{const { entry, modulesAfter } = $derived(row)}
	{#if !isMoving(row)}
		<span class="faint">-</span>
	{:else}
		{#if entry.safe}
			<span class="strong">{entry.safe}</span>
		{:else}
			<span class="muted">{m.package.noSafeInLine[lineUnit(entry.line)]}</span>
			{#if entry.saferLine}
				<span class="subline">
					{m.package.saferLine[lineUnit(entry.line)]} <span class="strong">{entry.saferLine}</span>
				</span>
			{/if}
		{/if}
		{#if modulesAfter}<span class="subline">{m.package.modulesLeft(modulesAfter)}</span>{/if}
	{/if}
{/snippet}

{#snippet severity(row: StackRow)}
	{const { stats, vulnerabilities } = $derived(row)}
	{const modules = $derived(isListed(row) ? row.modules : [])}
	{#if vulnerabilities.length}
		<SeverityBadge level={stats.top} />{#if vulnerabilities.some(({ kev }) => kev)}{@render kevTag()}{/if}
	{:else}
		<span class="muted">{nothingText(row, m)}</span>
		{#if modules.length}
			<span class="subline">
				<span class="strong">{m.check.moduleCount(modules.length)}</span>
				{#if modules.some(({ vulnerability }) => vulnerability.kev)}{@render kevTag()}{/if}
			</span>
		{/if}
	{/if}
{/snippet}

{#snippet counted(row: StackRow, value: number, className: string)}
	<td class={className}>
		{#if isListed(row) && row.entry.eol && !row.vulnerabilities.length}
			<span class="faint">-</span>
		{:else}
			{@render count(value)}
		{/if}
	</td>
{/snippet}

<TableScroll label={labels.table} fixed>
	<thead>
		<tr>
			<th class="key">{labels.name}</th>
			<th class="version">{labels.version}</th>
			<th class="safe">{m.package.columns.safe}</th>
			<th class="worst">
				<span class="ordered">
					<Tooltip text={m.check.order} trigger={orderHint} />{m.package.columns.severity}
				</span>
			</th>
			<th class="num total">{m.package.columns.total}</th>
			<th class="num critical">{m.severity.critical}</th>
			<th class="num high">{m.severity.high}</th>
			<th class="num moderate">{m.severity.moderate}</th>
			<th class="num low">{m.severity.low}</th>
			{#if onpick}<th class="found">{m.check.columns.files}</th>{/if}
			<th class="open"><span class="sr-only">{m.common.open}</span></th>
		</tr>
	</thead>
	<tbody>
		{#each rows as row (row.ids[0])}
			{const affected = $derived(isAffected(row))}
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (키보드는 행 안의 버튼으로 연다) -->
			<tr
				class={{ clickable: affected, fresh: isFresh(row) }}
				{@attach isFresh(row) && reveal}
				onclick={affected
					? () => {
							if (!String(getSelection())) onopen(row);
						}
					: undefined}
			>
				<td class="key">
					<StackName
						icon={isListed(row) && row.product.icon ? icons[row.product.icon] : undefined}
					>
						{#if affected}
							<button type="button" class="row-action" aria-label={openLabel(row)}>
								{@render wrappable(row.name)}
							</button>
						{:else if isListed(row)}
							<a
								href={resolve('/[lang=lang]/[...slug]', { lang, slug: row.product.slug }) +
									patchSearch(new URLSearchParams(), { eol: Boolean(row.entry.eol) })}
							>
								{@render wrappable(row.name)}
							</a>
						{:else}
							{@render wrappable(row.name)}
						{/if}
						{#snippet detail()}
							{#if isListed(row)}
								{m.roles[row.product.role]}{@render remove(row, 'in-name')}
							{:else}
								{m.check.osv.source(sourceText(row.library.source, m))}
							{/if}
						{/snippet}
					</StackName>
				</td>
				{#if isListed(row)}
					<td class="strong">{@render version(row)}</td>
					<td class="safe">{@render safe(row)}</td>
				{:else}
					<td class="strong">
						{row.version}
						{@render floor(row)}
						{#if row.safe}
							<span class="subline inline-safe">{m.check.safe.shortSafe(row.safe)}</span>
						{:else if row.saferLine}
							<span class="subline inline-safe">{m.check.safe.shortUpper(row.saferLine)}</span>
						{/if}
					</td>
					<td class="safe">
						{#if row.safe}
							<span class="strong">{row.safe}</span>
						{:else if row.saferLine}
							<span class="muted">
								{m.package.saferLine.major} <span class="strong">{row.saferLine}</span>
							</span>
						{:else}
							<span class="faint">-</span>
						{/if}
					</td>
				{/if}
				<td>{@render severity(row)}</td>
				{@render counted(row, row.vulnerabilities.length, 'num strong')}
				{@render counted(row, row.stats.counts.critical, 'num')}
				{@render counted(row, row.stats.counts.high, 'num')}
				{@render counted(row, row.stats.counts.moderate, 'num')}
				{@render counted(row, row.stats.counts.low, 'num')}
				{#if onpick}
					<td>
						<span class="files"><FileList files={row.files} /></span>
						{@render remove(row, 'in-file')}
					</td>
				{/if}
				<td class="chevron">{#if affected}<Icon name="chevronRight" />{/if}</td>
			</tr>
		{/each}
	</tbody>
</TableScroll>

<style>
	.ordered {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}

	.info {
		display: flex;
		color: var(--color-text-faint);
		cursor: help;
	}

	.info:hover,
	.info:focus-visible {
		color: var(--color-text);
	}

	.kev {
		display: inline-block;
		margin-left: var(--space-1-5);
		padding: 1px var(--space-1-5);
		border-radius: var(--radius-xs);
		background: var(--color-critical-surface);
		color: var(--color-critical-text);
		font-size: var(--font-size-xs);
		font-weight: var(--font-weight-semibold);
		line-height: 1.45;
		vertical-align: 1px;
	}

	.pick:not(:last-child) {
		display: block;
		margin-bottom: var(--space-1);
	}

	.fresh td {
		background: var(--color-highlight);
	}

	/* 남는 너비는 이름이 쓴다. 세 언어의 머리글과 배지가 들어가는 가장 좁은 너비다. */
	@media (min-width: 761px) {
		.version {
			width: 148px;
		}

		th.safe {
			width: 132px;
		}

		.worst {
			width: 168px;
		}

		.total,
		.high {
			width: 56px;
		}

		.critical {
			width: 68px;
		}

		.moderate {
			width: 82px;
		}

		.low,
		.open {
			width: 52px;
		}

		.found {
			width: 172px;
		}
	}

	tr td.strong {
		color: var(--color-text);
	}

	.in-name,
	.in-file {
		margin-left: var(--space-2);
	}

	.in-name,
	.inline-safe {
		display: none;
	}

	@media (max-width: 760px) {
		/* 파일 경로는 길이를 알 수 없다. 표가 끝없이 넓어지지 않게 안에서 줄을 바꾼다. */
		.files {
			display: inline-block;
			max-width: 360px;
			white-space: normal;
		}

		.safe,
		.in-file {
			display: none;
		}

		.inline-safe {
			display: block;
		}

		.in-name {
			display: inline;
			margin-left: var(--space-1-5);
		}

		.kev {
			display: table;
			margin: var(--space-0-5) 0 0;
		}
	}
</style>
