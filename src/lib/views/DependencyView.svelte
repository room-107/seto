<!-- 고른 버전의 BOM이 정하는 의존성 버전과 취약점. 버전과 열어 둔 의존성은 주소에 있다. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import type { PackageData, PackageSummary } from '#lib/data/types.ts';
	import emptySearch from '#lib/assets/empty-search.png';
	import {
		Button,
		Combobox,
		EmptyState,
		Icon,
		Panel,
		SectionTitle,
		SegmentedControl,
		SkeletonTable,
		Tooltip,
		type SegmentOption
	} from '#lib/design/index.ts';
	import { useLocale, useMessages } from '#lib/i18n/index.ts';
	import { buildBomReport, splitBom, type BomParts } from '#lib/stack/bom-report.ts';
	import type { StackCatalog } from '#lib/stack/catalog.ts';
	import { createStackClient } from '#lib/stack/client.ts';
	import { slugsOf } from '#lib/stack/items.ts';
	import { LibraryChecker } from '#lib/stack/library-checks.svelte.ts';
	import { filterByStatus, isListed, type StackData, type StackRow } from '#lib/stack/report.ts';
	import type { PackageQuery, QueryPatch, VulnerabilityStatus } from '#lib/view/query.ts';
	import LibraryListDialog from './stack/LibraryListDialog.svelte';
	import StackListDialog from './stack/StackListDialog.svelte';
	import StackTable from './stack/StackTable.svelte';
	import UnregisteredDialog from './stack/UnregisteredDialog.svelte';

	type Props = {
		summary: PackageSummary;
		data: PackageData;
		query: PackageQuery;
		onpatch: (patch: QueryPatch) => void;
	};

	let { summary, data, query, onpatch }: Props = $props();

	const m = useMessages();

	const client = createStackClient(useLocale());
	const checker = untrack(() => new LibraryChecker(client));

	/** 권장 버전을 정하려고 이어서 묻는 횟수. */
	const MAX_ROUNDS = 4;

	type Opened = { parts: BomParts; data: StackData; catalog: StackCatalog };

	const version = $derived(query.bom || summary.latest);
	const options = $derived(
		data.versions
			.filter(({ prerelease }) => !prerelease)
			.map((entry) => ({ value: entry.version }))
	);
	const listed = $derived(options.some(({ value }) => value === version));

	/** 마지막으로 연 버전. 다른 버전을 고르면 앞 버전의 확인을 이어 가지 않는다. */
	let current: Opened | undefined;

	/** BOM에 적힌 이름은 공개된 것이라 묻지 않고 OSV에서 확인한다. */
	async function check(opened: Opened) {
		let wanted = opened.parts.libraries;
		for (let round = 0; wanted.length && round < MAX_ROUNDS && current === opened; round++) {
			await checker.ask(wanted);
			wanted = buildBomReport(opened.parts, opened.data, opened.catalog, checker.results).ask;
		}
	}

	async function open(wanted: string): Promise<Opened | undefined> {
		const [contents, catalog] = await Promise.all([
			client.bom(summary.slug, wanted),
			client.catalog()
		]);
		if (!contents) return undefined;
		const parts = splitBom(contents, catalog);
		const opened = { parts, data: await client.products(slugsOf(parts.products)), catalog };
		if (wanted === version) {
			current = opened;
			void check(opened);
		}
		return opened;
	}

	let attempt = $state(0);
	const opening = $derived.by(() => {
		void attempt;
		return listed ? open(version) : undefined;
	});

	const status = $derived(query.status ?? '');
	let listing = $state(false);

	const statusOptions = (rows?: StackRow[]): SegmentOption<VulnerabilityStatus | ''>[] =>
		(
			[
				['', m.common.all],
				['affected', m.package.status.affected],
				['clean', m.package.status.clean]
			] as const
		).map(([value, label]) => ({
			value,
			label,
			count: rows && filterByStatus(rows, value).length
		}));

	const closeList = () => onpatch({ in: '', cve: '' });
	const select = (cve: string) => onpatch({ cve });
</script>

{#snippet hint(describedBy: string)}
	<button type="button" class="info" aria-label={m.dependencies.hint} aria-describedby={describedBy}>
		<Icon name="info" />
	</button>
{/snippet}

{#snippet head(rows?: StackRow[])}
	<div class="top">
		<SectionTitle title={m.dependencies.title} count={rows?.length} />
		<Tooltip text={m.dependencies.hint} trigger={hint} />
	</div>
	<div class="controls">
		<div class="picker">
			<Combobox
				label={m.check.picker.label(summary.name)}
				{options}
				value={version}
				emptyLabel={m.compare.noMatch}
				moreLabel={m.compare.moreOptions}
				error={listed ? undefined : m.compare.unknown}
				onchange={(bom) => onpatch({ bom, in: '', cve: '' })}
			/>
		</div>
		<SegmentedControl
			label={m.package.status.label}
			options={statusOptions(rows)}
			value={status}
			onchange={(next) => onpatch({ status: next })}
		/>
	</div>
{/snippet}

{#if opening}
	{#await opening}
		<Panel fill>
			{@render head()}
			<SkeletonTable label={m.dependencies.loading} columns={9} />
		</Panel>
	{:then opened}
		{#if opened}
			{const report = $derived(
				buildBomReport(opened.parts, opened.data, opened.catalog, checker.results)
			)}
			{const rows = $derived(filterByStatus(report.rows, status))}
			{const failed = $derived(report.unchecked.filter(({ reason }) => reason === 'failed').length)}
			{const row = $derived(query.in ? report.rows.find(({ ids }) => ids.includes(query.in)) : undefined)}
			{const product = $derived(row && isListed(row) ? opened.data.get(row.product.slug) : undefined)}
			<Panel fill>
				{@render head(report.rows)}
				{#if checker.pending || report.unchecked.length}
					<p class="notes">
						{#if checker.pending}<span>{m.check.osv.pending(checker.pending)}</span>{/if}
						{#if failed && !checker.pending}
							<span>
								{m.check.osv.failed(failed)}
								<Button variant="text" onclick={() => void check(opened)}>{m.package.retry}</Button>
							</span>
						{/if}
						{#if report.unchecked.length}
							<Button variant="text" opensDialog onclick={() => (listing = true)}>
								{m.check.unknown.count(report.unchecked.length)}
							</Button>
						{/if}
					</p>
				{/if}
				{#if rows.length}
					<StackTable
						{rows}
						icons={opened.catalog.icons}
						labels={{
							table: m.dependencies.tableLabel(summary.name, version),
							name: m.dependencies.open,
							version: m.package.columns.version
						}}
						onopen={({ ids }) => onpatch({ in: ids[0], cve: '' })}
					/>
				{:else}
					<EmptyState message={m.dependencies.empty} image={emptySearch}>
						<Button variant="text" onclick={() => onpatch({ status: '' })}>
							{m.check.clearFilters}
						</Button>
					</EmptyState>
				{/if}
			</Panel>
			<StackListDialog
				row={row && isListed(row) ? row : undefined}
				data={product === 'failed' ? undefined : product}
				textsOf={client.texts}
				cve={query.cve}
				onselect={select}
				onclose={closeList}
			/>
			<LibraryListDialog
				row={row && !isListed(row) ? row : undefined}
				cve={query.cve}
				onselect={select}
				onclose={closeList}
			/>
			<UnregisteredDialog
				open={listing}
				rows={report.unchecked}
				labels={{
					title: m.check.unknown.count(report.unchecked.length),
					lead: m.check.unknown.lead,
					name: m.dependencies.open,
					version: m.package.columns.version
				}}
				onclose={() => (listing = false)}
			/>
		{:else}
			<Panel fill>
				{@render head()}
				<EmptyState message={m.dependencies.missing} />
			</Panel>
		{/if}
	{:catch}
		<Panel fill>
			{@render head()}
			<EmptyState message={m.dependencies.loadFailed}>
				<Button variant="text" onclick={() => attempt++}>{m.package.retry}</Button>
			</EmptyState>
		</Panel>
	{/await}
{:else}
	<Panel fill>{@render head()}</Panel>
{/if}

<p class="sr-only" role="status">{checker.pending ? m.check.osv.pending(checker.pending) : ''}</p>

<style>
	.top {
		display: flex;
		align-items: center;
		gap: var(--space-1-5);
		margin-bottom: var(--space-4);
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

	.controls {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: var(--space-4) var(--space-5);
		margin-bottom: var(--space-5);
	}

	.picker {
		width: 220px;
	}

	.notes {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-4);
		margin-bottom: var(--space-4);
		color: var(--color-text-muted);
	}

	@media (max-width: 760px) {
		.controls {
			display: block;
		}

		.picker {
			width: auto;
			margin-bottom: var(--space-4);
		}
	}
</style>
