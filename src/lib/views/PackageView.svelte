<!-- 패키지 화면. data가 오기 전에는 머리와 표의 앞부분(preview)을 보여준다. -->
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
		Icon,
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
	} from 'room-107-design-system';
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
		toRows,
		type VersionRow
	} from '#lib/view/versions.ts';
	import { recommendedOf } from '#lib/view/compare.ts';
	import type { VersionPreview } from '#lib/view/preview.ts';
	import type { RecentVulnerability } from '#lib/view/recent.ts';
	import { countModules } from '#lib/view/related.ts';
	import CompareView from './CompareView.svelte';
	import DependencyView from './DependencyView.svelte';
	import NearbyPackages, { type NearbyPackage } from './NearbyPackages.svelte';
	import PackageScope from './PackageScope.svelte';
	import RecentVulnerabilities from './RecentVulnerabilities.svelte';
	import RelatedTable from './RelatedTable.svelte';
	import SubscribeButton from './SubscribeButton.svelte';
	import VersionTable from './VersionTable.svelte';
	import VulnerabilityDialog from './VulnerabilityDialog.svelte';

	type Props = {
		summary: PackageSummary;
		/** 화면 제목. 이름이 같은 패키지가 또 있으면 저장소 이름이 붙는다. */
		label: string;
		/** 공유할 때 붙는 제목. */
		title: string;
		icon?: BrandIconRef;
		/** 버전 표의 앞부분. data가 오기 전에 보인다. 주소에 조건이 있으면 다른 표를 보이게 되므로 없다. */
		preview?: VersionPreview;
		/** 최근 공개된 취약점. data가 오기 전에도 보인다. */
		recent: RecentVulnerability[];
		/** 이어 볼 패키지. */
		nearby: NearbyPackage[];
		data?: PackageData;
		failed?: boolean;
		query: PackageQuery;
		onpatch: (patch: QueryPatch) => void;
		/** 지금 주소에서 일부만 바꾼 주소. 화면을 옮기는 링크에 쓴다. */
		hrefOf: (patch: QueryPatch) => string;
	};

	let {
		summary,
		label,
		title,
		icon,
		preview,
		recent,
		nearby,
		data,
		failed = false,
		query,
		onpatch,
		hrefOf
	}: Props = $props();

	const m = useMessages();

	/** 표시 상자의 항목. 값은 주소 쿼리의 이름과 같다. */
	type ShowOption = 'pre' | 'eol';

	const optional = $derived(data?.related.filter((pkg) => pkg.lockstep) ?? []);
	const independent = $derived(data?.related.filter((pkg) => !pkg.lockstep) ?? []);
	const scoped = $derived(
		summary.related.count > 0 || (summary.packages?.length ?? 0) > 1 || !!data?.bundled?.length
	);
	const base = $derived([summary.packages?.[0] ?? summary.name, ...(data?.bundled ?? [])]);

	/** 표의 줄마다 권장 버전을 찾지 않게 한 번에 세어 둔다. */
	const moduleCounts = $derived(data ? countModules(data) : preview?.modules);

	/** 선택 모듈에 해당 버전이 없으면 건수를 표시하지 않는다. */
	function optionalCountOf(entry: VersionEntry): number | undefined {
		return entry.related ? moduleCounts?.get(entry.version) : undefined;
	}

	/** 버튼이 늦게 나타나 옆 버튼을 밀지 않게, 데이터를 받기 전에는 비교할 수 있다고 본다. */
	const comparable = $derived(!data || data.versions.length > 1);

	/** 비교 화면의 주소. 공유한 주소의 뜻이 데이터가 바뀌어도 그대로이게 권장 버전도 주소에 적는다. */
	const compareFrom = (from: string) =>
		hrefOf({
			view: 'compare',
			from,
			to: recommendedOf(data?.versions.find((entry) => entry.version === from)),
			at: '',
			in: '',
			rel: false,
			cve: ''
		});
	/** 버전 표 대신 연 화면. */
	const screen = $derived(query.view === 'dependencies' && !summary.bom ? undefined : query.view);
	const CLOSED = { at: '', in: '', rel: false, cve: '' };
	const listHref = $derived(hrefOf({ view: undefined, from: '', to: '', bom: '', ...CLOSED }));
	const dependenciesHref = $derived(
		hrefOf({ view: 'dependencies', bom: summary.latest, status: '', ...CLOSED })
	);

	const rows = $derived(data ? toRows(data) : []);
	const filtered = $derived(data ? filterRows(rows, data, query) : []);
	const visible = $derived(sortRows(filterByStatus(filtered, query.status), query.sort));
	/** 다른 조건에는 맞지만 지원이 끝나 숨긴 버전의 수. 표가 비었을 때 알린다. */
	const hiddenEol = $derived(
		data && !query.eol && !visible.length
			? filterByStatus(filterRows(rows, data, { ...query, eol: true }), query.status).length
			: 0
	);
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

<svelte:head>
	<!-- 미리 만든 HTML은 주소의 조건을 모른다. 조건이 있으면 첫 페인트부터 표의 앞부분을 숨긴다. -->
	<script>
		document.documentElement.toggleAttribute('data-query', location.search !== '');
	</script>
</svelte:head>

{#snippet versionTable(shownRows: VersionRow[])}
	<VersionTable
		label={m.package.tableLabel(summary.name)}
		rows={shownRows}
		sort={query.sort}
		{scoped}
		onsort={(key) => onpatch({ sort: nextSort(query.sort, key) })}
		onopen={(version) => onpatch({ at: version, in: '', rel: false, cve: '' })}
		relatedCount={moduleCounts ? optionalCountOf : undefined}
		onopenRelated={(version) => onpatch({ at: version, in: '', rel: true, cve: '' })}
		modulesOf={(version) => moduleCounts?.get(version) ?? 0}
	/>
{/snippet}

<main class="container fill">
	<Panel>
		<div class="heading">
			<PackageLogo {icon} size="lg" />
			<div class="title">
				<h1>{label}</h1>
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
			<div class="actions">
				<SubscribeButton
					name={summary.name}
					slug={summary.slug}
					baseOnly={summary.related.count > 0}
				/>
				<ShareButton
					compact
					label={m.common.share}
					copiedLabel={m.common.copied}
					{title}
				/>
				{#if screen}
					<a class="control" href={listHref} aria-label={m.compare.back}>
						<Icon name="list" /><span class="action-label">{m.compare.back}</span>
					</a>
				{:else}
					{#if summary.bom}
						<a class="control" href={dependenciesHref} aria-label={m.dependencies.open}>
							<Icon name="layers" /><span class="action-label">{m.dependencies.open}</span>
						</a>
					{/if}
					{#if comparable}
						<a class="control" href={compareFrom('')} aria-label={m.compare.open}>
							<Icon name="compare" /><span class="action-label">{m.compare.open}</span>
						</a>
					{/if}
				{/if}
			</div>
		</div>
		{#if !screen}
			<div class="chips">
				<SegmentedControl
					label={scoped ? m.package.scope.baseStatus : m.package.status.label}
					options={statusOptions}
					value={query.status ?? ''}
					onchange={(status) => onpatch({ status })}
				/>
			</div>
		{/if}
	</Panel>

	{#if data && scoped && screen !== 'dependencies'}
		<PackageScope {base} optional={optional.map((pkg) => pkg.name)} hasIndependent={independent.length > 0} />
	{/if}

	{#if summary.advisoryScope}
		<Panel variant="notice" tag="div">{m.package.advisoryScope[summary.advisoryScope]}</Panel>
	{/if}

	{#if data && screen === 'compare'}
		<CompareView
			{summary}
			{data}
			{query}
			{onpatch}
		/>
	{:else if data && screen === 'dependencies'}
		<DependencyView {summary} {data} {query} {onpatch} />
	{:else}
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
				{#if preview?.rows.length}
					<div class="preview">{@render versionTable(preview.rows)}</div>
				{/if}
				<div class="waiting"><SkeletonTable label={m.package.loading} columns={10} /></div>
			{:else if visible.length}
				{@render versionTable(visible)}
			{:else}
				<EmptyState message={m.package.empty} image={emptySearch}>
					{#if hiddenEol}
						<Button variant="text" onclick={() => onpatch({ eol: true })}>
							{m.package.eol.show(hiddenEol)}
						</Button>
					{:else}
						<Button
							variant="text"
							onclick={() => onpatch({ q: '', major: '', status: '', pre: false, eol: false })}
						>
							{m.common.reset}
						</Button>
					{/if}
				</EmptyState>
			{/if}
		</Panel>

		{#if !screen && recent.length}
			<RecentVulnerabilities
				{recent}
				baseOnly={scoped}
				onopen={(id) => onpatch({ cve: id, at: '', in: '', rel: false })}
			/>
		{/if}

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

		{#if !screen && nearby.length}
			<NearbyPackages packages={nearby} />
		{/if}
	{/if}
</main>

{#if data && !screen}
	<VulnerabilityDialog {summary} {data} {query} {onpatch} {scoped} compareHref={comparable ? compareFrom : undefined} />
{/if}

<style>
	.heading {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-4);
	}

	/* 이름 옆이 이보다 좁아지면 버튼 묶음이 아래 줄로 내려간다. */
	.title {
		flex: 1 1 360px;
	}

	.actions {
		display: flex;
		white-space: nowrap;
		gap: var(--space-2);
		margin-left: auto;
		align-self: flex-start;
	}

	.actions a {
		text-decoration: none;
		color: var(--color-text-secondary);
	}

	.facts {
		margin-top: var(--space-1);
		color: var(--color-text-muted);
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-4);
	}

	.facts b {
		font-weight: var(--font-weight-semibold);
		color: var(--color-text);
	}

	.chips {
		margin-top: var(--space-5);
	}

	/* 표의 앞부분이 있으면 뼈대는 숨긴다. 주소에 조건이 있으면 거꾸로다. */
	.preview,
	:global(html[data-query]) .waiting {
		display: contents;
	}

	.preview + .waiting,
	:global(html[data-query]) .preview {
		display: none;
	}

	.lead {
		margin: var(--space-1) 0 var(--space-4);
		color: var(--color-text-muted);
	}

	/* 좁은 화면에서는 이름 옆이 좁아 설명을 아래 줄에 화면 너비로 둔다. */
	@media (max-width: 760px) {
		.heading {
			display: grid;
			grid-template-columns: auto minmax(0, 1fr) auto;
			gap: var(--space-3);
		}

		.title {
			display: contents;
		}

		h1 {
			overflow-wrap: anywhere;
		}

		.actions {
			grid-area: 1 / 3;
			align-self: center;
		}

		.facts {
			grid-column: 1 / -1;
			margin-top: 0;
		}

		.action-label {
			display: none;
		}
	}
</style>
