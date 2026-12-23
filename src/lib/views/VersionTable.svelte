<script lang="ts">
	import { Icon, SeverityBadge, SortHeader, TableScroll } from '#lib/design/index.ts';
	import { useMessages } from '#lib/i18n/index.ts';
	import type { Sort, SortKey } from '#lib/view/query.ts';
	import type { VersionEntry } from '#lib/data/types.ts';
	import { lineUnit, type VersionRow } from '#lib/view/versions.ts';
	import { statCells, unassessedCells } from './cells.svelte';

	type Props = {
		label: string;
		rows: VersionRow[];
		sort?: Sort;
		scoped?: boolean;
		onsort: (key: SortKey) => void;
		onopen: (version: string) => void;
		/** 함께 배포되는 선택 모듈의 취약점 수. 모듈이 배포되지 않은 줄은 건수가 없다. */
		relatedCount?: (entry: VersionEntry) => number | undefined;
		onopenRelated?: (version: string) => void;
		/** 그 버전의 선택 모듈에 걸린 취약점 수. 권장 버전 옆에 적는다. */
		modulesOf?: (version: string) => number;
	};

	let {
		label,
		rows,
		sort,
		scoped = false,
		onsort,
		onopen,
		relatedCount,
		onopenRelated,
		modulesOf
	}: Props = $props();

	const m = useMessages();
	const columns = m.package.columns;
	const hints = m.package.hints;

	/** 표에 보이는 가장 새로운 계열을 예로 든다. 정렬을 바꿔도 그대로다. */
	const safeHint = $derived.by(() => {
		const { line } = rows.reduce((newest, row) => (row.rank < newest.rank ? row : newest)).entry;
		return hints.safe[lineUnit(line)](line);
	});

	function directionOf(key: SortKey) {
		return sort?.key === key ? sort.direction : undefined;
	}
</script>

{#snippet sortable(key: SortKey, text: string, className?: string, hint?: string)}
	<SortHeader
		class={className}
		label={text}
		{hint}
		direction={directionOf(key)}
		onsort={() => onsort(key)}
	/>
{/snippet}

{#snippet eolMark(entry: VersionEntry)}
	{#if entry.eol}<span class="subline">{m.package.eol.label}</span>{/if}
{/snippet}

{#snippet safeVersion(entry: VersionEntry)}
	{const recommended = $derived(entry.safe ?? entry.saferLine)}
	{const modules = $derived(recommended ? (modulesOf?.(recommended) ?? 0) : 0)}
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
	{#if modules}<span class="subline">{m.package.modulesLeft(modules)}</span>{/if}
{/snippet}

{#snippet versionLabel(version: string)}
	{#if version.includes('-')}
		{version.slice(0, version.indexOf('-'))}<span class="subline"
			>{version.slice(version.indexOf('-') + 1)}</span
		>
	{:else}
		{version}
	{/if}
{/snippet}

<TableScroll {label}>
	<thead>
		<tr>
			{@render sortable('version', columns.version, 'key')}
			<SortHeader
				label={columns.released}
				direction={directionOf('released')}
				onsort={() => onsort('released')}
			/>
			{@render sortable('severity', columns.severity)}
			{@render sortable('total', scoped ? m.package.scope.base : columns.total, 'num')}
			{#if relatedCount}
				<th class="num">{m.package.scope.optional}</th>
			{/if}
			<th class="num">Critical</th>
			<th class="num">High</th>
			<th class="num">Moderate</th>
			<th class="num">Low</th>
			{@render sortable('cvss', columns.cvss, 'num', hints.cvss)}
			{@render sortable('epss', columns.epss, 'num', hints.epss)}
			<SortHeader label={columns.safe} hint={safeHint} />
			<th><span class="sr-only">{m.common.open}</span></th>
		</tr>
	</thead>
	<tbody>
		{#each rows as row (row.entry.version)}
			{@render line(row)}
		{/each}
	</tbody>
</TableScroll>

{#snippet line(row: VersionRow)}
	{#snippet optionalCell()}
		{@render relatedCell(row.entry, relatedCount?.(row.entry))}
	{/snippet}
	{#if row.entry.vulns.length}
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (키보드는 행 안의 버튼으로 연다) -->
		<tr
			class="clickable"
			onclick={() => {
				if (!String(getSelection())) onopen(row.entry.version);
			}}
		>
			<td class="key">
				<button
					type="button"
					class="row-action"
					aria-label={m.package.openVersion(row.entry.version, row.entry.vulns.length)}
				>
					{@render versionLabel(row.entry.version)}
				</button>
				{@render eolMark(row.entry)}
			</td>
			<td>{row.entry.released}</td>
			<td><SeverityBadge level={row.top} /></td>
			{@render statCells(row.entry.vulns.length, row, m.common.epssBelow, optionalCell)}
			<td>{@render safeVersion(row.entry)}</td>
			<td class="chevron"><Icon name="chevronRight" /></td>
		</tr>
	{:else}
		<tr>
			<td class="key">{@render versionLabel(row.entry.version)}{@render eolMark(row.entry)}</td>
			<td>{row.entry.released}</td>
			{#if row.entry.eol}
				<!-- 지원이 끝난 뒤로는 평가되지 않았으니 취약점이 없다고도, 0건이라고도 적지 않는다. -->
				<td><span class="muted">{m.package.eol.label}</span></td>
				{@render unassessedCells(optionalCell)}
				<td>
					{#if row.entry.saferLine}
						{@render safeVersion(row.entry)}
					{:else}
						<span class="faint">-</span>
					{/if}
				</td>
			{:else}
				<td><SeverityBadge level="none" /></td>
				{@render statCells(0, row, m.common.epssBelow, optionalCell)}
				<td><span class="faint">-</span></td>
			{/if}
			<td class="chevron"></td>
		</tr>
	{/if}
{/snippet}

{#snippet relatedCell(entry: VersionEntry, count: number | undefined)}
	{#if relatedCount}
		<td class="num">
			{#if count}
				<button
					type="button"
					class="related"
					aria-label={m.package.relatedOpen(entry.version, count)}
					onclick={(event) => {
						event.stopPropagation();
						onopenRelated?.(entry.version);
					}}
				>
					{m.common.count(count)}
				</button>
			{:else}
				<span class="faint">{count === 0 && !entry.eol ? 0 : '-'}</span>
			{/if}
		</td>
	{/if}
{/snippet}

<style>
	.related {
		padding: 2px var(--space-2);
		border-radius: var(--radius-xs);
		background: var(--color-surface-sunken);
		font-weight: var(--font-weight-semibold);
		color: var(--color-text);
	}

	.related:hover {
		background: var(--color-border);
	}
</style>
