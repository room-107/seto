<!-- 패키지 화면. data가 오기 전에는 머리와 자리만 보여준다. -->
<script lang="ts">
	import type {
		BrandIconRef,
		PackageData,
		PackageSummary,
		VersionEntry
	} from '#lib/data/types.ts';
	import emptySearch from '#lib/assets/empty-search.png';
	import {
		Button,
		EmptyState,
		MultiSelect,
		PackageLogo,
		Panel,
		SearchField,
		SectionTitle,
		SegmentedControl,
		SkeletonTable,
		Select,
		ShareButton,
		Toolbar,
		type MultiSelectOption,
		type SegmentOption
	} from '#lib/design/index.ts';
	import { useMessages } from '#lib/i18n/index.ts';
	import { REGISTRY_NAMES } from '#lib/registries.ts';
	import {
		nextSort,
		type PackageQuery,
		type QueryPatch,
		type VulnerabilityStatus
	} from '#lib/view/query.ts';
	import {
		filterByStatus,
		filterRows,
		hasEol,
		listLines,
		sortRows,
		toRows
	} from '#lib/view/versions.ts';
	import { relatedAt } from '#lib/view/related.ts';
	import PackageScope from './PackageScope.svelte';
	import RelatedTable from './RelatedTable.svelte';
	import VersionTable from './VersionTable.svelte';
	import VulnerabilityDialog from './VulnerabilityDialog.svelte';

	type Props = {
		summary: PackageSummary;
		icon?: BrandIconRef;
		data?: PackageData;
		failed?: boolean;
		query: PackageQuery;
		onpatch: (patch: QueryPatch) => void;
	};

	let { summary, icon, data, failed = false, query, onpatch }: Props = $props();

	const m = useMessages();

	/** 표시 상자의 항목. 값은 주소 쿼리의 이름과 같다. */
	type ShowOption = 'pre' | 'eol';

	const optional = $derived(data?.related.filter((pkg) => pkg.lockstep) ?? []);
	const independent = $derived(data?.related.filter((pkg) => !pkg.lockstep) ?? []);
	const scoped = $derived(
		summary.related.count > 0 || (summary.packages?.length ?? 0) > 1 || !!data?.bundled?.length
	);
	const base = $derived([summary.packages?.[0] ?? summary.name, ...(data?.bundled ?? [])]);

	/** 선택 모듈에 해당 버전이 없으면 건수를 표시하지 않는다. */
	function optionalCountOf(entry: VersionEntry): number | undefined {
		return data && entry.related ? relatedAt(data, entry).length : undefined;
	}

	const rows = $derived(data ? toRows(data) : []);
	const filtered = $derived(data ? filterRows(rows, data, query) : []);
	const visible = $derived(sortRows(filterByStatus(filtered, query.status), query.sort));
	// 지원 종료 버전 가운데 취약점이 없는 것은 있음에도 없음에도 들지 않아, 둘을 더해도 전체보다 적을 수 있다.
	const statusOptions = $derived.by<SegmentOption<VulnerabilityStatus | ''>[]>(() => {
		const count = (status?: VulnerabilityStatus) =>
			data ? filterByStatus(filtered, status).length : undefined;
		return [
			{ value: '', label: m.common.all, count: count() },
			{ value: 'affected', label: m.package.status.affected, count: count('affected') },
			{ value: 'clean', label: m.package.status.clean, count: count('clean') }
		];
	});
	const withEol = $derived(data ? hasEol(data) : false);
	// 지원 종료는 그런 버전이 있는 패키지에서만 고를 수 있게 한다.
	const showOptions = $derived<MultiSelectOption<ShowOption>[]>([
		{ value: 'pre', label: m.package.prerelease },
		...(withEol ? [{ value: 'eol' as const, label: m.package.eol.label }] : [])
	]);
	const shown = $derived(showOptions.map((option) => option.value).filter((key) => query[key]));
	const majorOptions = $derived([
		{ value: '', label: m.package.allMajors },
		...(data ? listLines(data) : []).map((line) => ({ value: line, label: `${line}.x` }))
	]);
</script>

<main class="container fill">
	<Panel>
		<div class="heading">
			<PackageLogo {icon} size="lg" />
			<div>
				<h1>{summary.name}</h1>
				<p class="facts">
					<span>{m.package.latest} <b>{summary.latest}</b></span>
					<span>
						{#if scoped}<b>{m.package.scope.base}:</b>{/if}
						{#if summary.latestCount}
							{m.package.latestAffected(m.severity[summary.latestSeverity], summary.latestCount)}
						{:else}
							{m.common.noKnown}
						{/if}
					</span>
					<span>
						{scoped ? m.package.scope.baseTotal : m.package.total}
						<b>{m.common.count(summary.total)}</b>
					</span>
					<a href={summary.registryUrl} target="_blank" rel="noopener">
						{m.package.viewOn(REGISTRY_NAMES[summary.ecosystem] ?? m.package.vendorAdvisories)}
					</a>
				</p>
			</div>
			<div class="share">
				<ShareButton
					compact
					label={m.common.share}
					copiedLabel={m.common.copied}
					title={m.package.title(summary.name)}
				/>
			</div>
		</div>
		<div class="chips">
			<SegmentedControl
				label={scoped ? m.package.scope.baseStatus : m.package.status.label}
				options={statusOptions}
				value={query.status ?? ''}
				onchange={(status) => onpatch({ status })}
			/>
		</div>
	</Panel>

	{#if data && scoped}
		<PackageScope {base} optional={optional.map((pkg) => pkg.name)} hasIndependent={independent.length > 0} />
	{/if}

	{#if summary.advisoryScope}
		<Panel variant="notice" tag="div">{m.package.advisoryScope[summary.advisoryScope]}</Panel>
	{/if}

	<Panel fill>
		<Toolbar title={m.package.versions} count={data ? visible.length : undefined}>
			<SearchField label={m.package.search} value={query.q} oninput={(q) => onpatch({ q })} />
			<Select
				label={m.package.major}
				options={majorOptions}
				value={query.major}
				onchange={(major) => onpatch({ major })}
			/>
			<MultiSelect
				label={m.package.show}
				options={showOptions}
				values={shown}
				align="end"
				onchange={(values) =>
					onpatch(
						Object.fromEntries(showOptions.map(({ value }) => [value, values.includes(value)]))
					)}
			/>
		</Toolbar>
		{#if failed}
			<EmptyState message={m.package.loadFailed}>
				<Button variant="text" onclick={() => location.reload()}>{m.package.retry}</Button>
			</EmptyState>
		{:else if !data}
			<SkeletonTable label={m.package.loading} columns={10} />
		{:else if visible.length}
			<VersionTable
				label={m.package.tableLabel(summary.name)}
				rows={visible}
				sort={query.sort}
				{scoped}
				onsort={(key) => onpatch({ sort: nextSort(query.sort, key) })}
				onopen={(version) => onpatch({ at: version, in: '', rel: false, cve: '' })}
				relatedCount={optional.length ? optionalCountOf : undefined}
				onopenRelated={(version) => onpatch({ at: version, in: '', rel: true, cve: '' })}
			/>
		{:else}
			<EmptyState message={m.package.empty} image={emptySearch}>
				<Button
					variant="text"
					onclick={() => onpatch({ q: '', major: '', status: '', pre: false, eol: true })}
				>
					{m.common.reset}
				</Button>
			</EmptyState>
		{/if}
	</Panel>

	{#if independent.length}
		<Panel id="related">
			<SectionTitle title={m.package.related.title} count={independent.length} />
			<p class="lead">{m.package.related.lead}</p>
			<RelatedTable
				related={independent}
				{icon}
				onopen={(name) => onpatch({ at: '', in: name, rel: false, cve: '' })}
			/>
		</Panel>
	{/if}
</main>

{#if data}
	<VulnerabilityDialog {summary} {data} {query} {onpatch} {scoped} />
{/if}

<style>
	.heading {
		display: flex;
		align-items: center;
		gap: var(--space-4);
	}

	.share {
		margin-left: auto;
		align-self: flex-start;
	}

	.facts {
		margin-top: var(--space-1);
		color: var(--color-text-muted);
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-0-5) 18px;
	}

	.facts b {
		font-weight: var(--font-weight-semibold);
		color: var(--color-text);
	}

	.chips {
		margin-top: var(--space-5);
	}

	.lead {
		margin: var(--space-1) 0 var(--space-4);
		color: var(--color-text-muted);
	}

	@media (max-width: 760px) {
		.heading {
			align-items: flex-start;
		}
	}
</style>
