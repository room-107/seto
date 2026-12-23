<!-- 지금 버전에서 다른 버전으로 옮기면 어떤 취약점이 해결되고 남는지 보여준다. 두 버전은 주소에 있다. -->
<script lang="ts">
	import type {
		PackageData,
		PackageSummary,
		VersionEntry,
		Vulnerability
	} from '#lib/data/types.ts';
	import { Button, Combobox, Dialog, Icon, Panel, SectionTitle } from '#lib/design/index.ts';
	import { useMessages } from '#lib/i18n/index.ts';
	import {
		GROUP_KEYS,
		compareVersions,
		modulesLeft,
		recommendedOf,
		targetAfterChange,
		verdictOf,
		type Groups,
		type ReadyComparison
	} from '#lib/view/compare.ts';
	import type { PackageQuery, QueryPatch } from '#lib/view/query.ts';
	import CompareCounts from './CompareCounts.svelte';
	import VulnerabilityList from './VulnerabilityList.svelte';
	import VulnerabilityPane from './VulnerabilityPane.svelte';

	type Props = {
		summary: PackageSummary;
		data: PackageData;
		query: PackageQuery;
		/** 버전 표로 돌아가는 주소. */
		backHref: string;
		onpatch: (patch: QueryPatch) => void;
	};

	let { summary, data, query, backHref, onpatch }: Props = $props();

	const m = useMessages();

	const comparison = $derived(compareVersions(data, query));
	/** 선택 모듈을 따로 세는 패키지. 기본 구성만의 결론을 전체의 결론으로 읽지 않게 이름을 붙인다. */
	const modular = $derived(data.related.some((pkg) => pkg.lockstep));
	const recommended = $derived(
		recommendedOf(data.versions.find((entry) => entry.version === comparison.from))
	);

	const recommendedModules = $derived(recommended ? modulesLeft(data, recommended) : 0);

	// 정식 버전을 먼저 보이고, 프리릴리스는 글자를 쳐서 찾게 뒤에 둔다.
	const options = $derived.by(() => {
		const noteOf = (entry: VersionEntry) =>
			entry.eol ? m.package.eol.label : entry.prerelease ? m.package.prerelease : undefined;
		const list = data.versions.map((entry) => ({
			value: entry.version,
			prerelease: entry.prerelease,
			note: noteOf(entry)
		}));
		return [...list.filter((item) => !item.prerelease), ...list.filter((item) => item.prerelease)];
	});
	const targetOptions = $derived(
		options.map((option) =>
			option.value === recommended ? { ...option, note: m.package.columns.safe } : option
		)
	);

	const errorOf = (version: string) =>
		comparison.kind === 'unknown' && comparison.unknown.includes(version)
			? m.compare.unknown
			: undefined;

	const incomplete = $derived.by(() => {
		if (comparison.kind !== 'incomplete' || !comparison.entry) return m.compare.pick;
		const { vulns, eol } = comparison.entry;
		return vulns.length || eol ? m.compare.noRecommended : m.compare.currentClean;
	});

	/** 상세로 연 취약점. 같은 번호가 기본 구성과 선택 모듈에 따로 있을 수 있어 rel로 가린다. */
	const selected = $derived.by(() => {
		if (!query.cve) return undefined;
		const optional = query.rel && comparison.kind === 'ready' ? comparison.optional : undefined;
		const pool = query.rel ? Object.values(optional?.groups ?? {}).flat() : data.vulnerabilities;
		const vulnerability = pool.find((item) => item.id === query.cve);
		return (
			vulnerability && {
				vulnerability,
				packageName:
					optional?.packages.get(vulnerability.id)?.join(', ') ??
					vulnerability.package ??
					summary.packages?.[0] ??
					summary.name
			}
		);
	});
	/** 상세의 범위에 표시할 버전. 옮길 버전에만 있는 취약점이면 옮길 버전이다. */
	const selectedVersion = $derived.by(() => {
		if (!selected || comparison.kind !== 'ready') return undefined;
		const groups = query.rel ? comparison.optional?.groups : comparison.base;
		return groups?.added.includes(selected.vulnerability) ? comparison.to : comparison.from;
	});

	/** 지원이 끝난 버전에서 빠진 취약점은 고쳐진 것이 아니라 평가되지 않은 것일 수 있다. */
	const groupLabels = $derived({
		fixed:
			comparison.kind === 'ready' && comparison.target.eol
				? m.compare.groups.missing
				: m.compare.groups.fixed,
		remaining: m.compare.groups.remaining,
		added: m.compare.groups.added
	});

	function headline(result: ReadyComparison): string {
		const { fixed, remaining, added } = result.base;
		const verdict = verdictOf(result);
		const text = m.compare.verdict;
		switch (verdict) {
			case 'fixed':
				return text.fixed(fixed.length);
			case 'mixed':
				return text.mixed(fixed.length, added.length);
			case 'worse':
				return text.worse(added.length);
			case 'unchanged':
				return text.unchanged(remaining.length);
			default:
				return text[verdict];
		}
	}

	/** 결론을 읽을 때 같이 알아야 할 것. */
	function cautions({ current, target, downgrade }: ReadyComparison): string[] {
		return [
			...(downgrade ? [m.compare.downgrade] : []),
			...(target.prerelease ? [m.compare.prerelease] : []),
			...[current, target]
				.filter((entry) => entry.eol)
				.map((entry) =>
					m.compare.eol(
						entry.version,
						typeof entry.eol === 'string' ? m.dialog.eol(entry.eol) : m.dialog.eolUndated
					)
				)
		];
	}

	const exploited = (list: Vulnerability[]) => list.filter((vulnerability) => vulnerability.kev).length;
</script>

{#snippet versionTotal(entry: VersionEntry, count: number)}
	<span>
		<b>{entry.version}</b>
		{#if count}
			{m.common.count(count)}
		{:else}
			{entry.eol ? m.package.eol.label : m.common.noKnown}
		{/if}
	</span>
{/snippet}

{#snippet totals(
	{ current, target }: ReadyComparison,
	counts: { current: number; target: number },
	label?: string
)}
	<p class="totals">
		{#if label}<span>{label}:</span>{/if}
		{@render versionTotal(current, counts.current)}
		<Icon name="arrowRight" />
		{@render versionTotal(target, counts.target)}
	</p>
{/snippet}

{#snippet lists(
	groups: Groups<Vulnerability>,
	open: (id: string) => void,
	packageOf: (vulnerability: Vulnerability) => string | undefined
)}
	{#each GROUP_KEYS as key (key)}
		{#if groups[key].length}
			{const packages = $derived(new Map(groups[key].map((item) => [item.id, packageOf(item)])))}
			<section class="group" data-list={key}>
				<SectionTitle title={groupLabels[key]} count={groups[key].length} />
				<div class="flush">
					<VulnerabilityList
						vulnerabilities={groups[key]}
						q=""
						packageOf={(id) => packages.get(id)}
						onopen={open}
					/>
				</div>
			</section>
		{/if}
	{/each}
{/snippet}

<Panel>
	<div class="top">
		<SectionTitle title={m.compare.open} />
		<Button variant="text" href={backHref}>{m.compare.back}</Button>
	</div>
	{#if data.versions.length < 2}
		<p class="guide">{m.compare.single}</p>
	{:else}
		<div class="pickers">
			<Combobox
				label={m.compare.from}
				{options}
				value={comparison.from}
				placeholder={m.compare.placeholder}
				emptyLabel={m.compare.noMatch}
				moreLabel={m.compare.moreOptions}
				error={errorOf(comparison.from)}
				onchange={(from) =>
					onpatch({ from, to: targetAfterChange(data, comparison, from), cve: '', rel: false })}
			/>
			<span class="arrow"><Icon name="arrowRight" /></span>
			<Combobox
				label={m.compare.to}
				options={targetOptions}
				value={comparison.to}
				placeholder={m.compare.placeholder}
				emptyLabel={m.compare.noMatch}
				moreLabel={m.compare.moreOptions}
				error={errorOf(comparison.to)}
				onchange={(to) => onpatch({ to, cve: '', rel: false })}
			/>
			{#if recommended && recommended !== comparison.to}
				<div class="recommended">
					<Button variant="text" onclick={() => onpatch({ to: recommended, cve: '', rel: false })}>
						{m.compare.useRecommended(
							recommendedModules
								? m.package.withModules(recommended, recommendedModules)
								: recommended
						)}
					</Button>
				</div>
			{/if}
		</div>

		{#if comparison.kind === 'ready'}
			{const { base, current, target } = $derived(comparison)}
			{const fixedExploited = $derived(target.eol ? 0 : exploited(base.fixed))}
			{const leftExploited = $derived(exploited([...base.remaining, ...base.added]))}
			<div class="verdict" aria-live="polite">
				<p class="headline">
					{#if modular}{m.package.scope.base}:{/if}
					{headline(comparison)}
				</p>
				{@render totals(
					comparison,
					{ current: current.vulns.length, target: target.vulns.length },
					modular ? m.package.scope.base : undefined
				)}
				{#if comparison.optional}
					{@render totals(comparison, comparison.optional.totals, m.package.scope.optional)}
				{/if}
				{#if fixedExploited}<p class="exploited">{m.compare.exploitedFixed(fixedExploited)}</p>{/if}
				{#if leftExploited}<p class="exploited">{m.compare.exploitedLeft(leftExploited)}</p>{/if}
				{#each cautions(comparison) as caution (caution)}<p class="caution">{caution}</p>{/each}
				{#if comparison.downgrade}
					<Button
						variant="text"
						onclick={() =>
							onpatch({ from: comparison.to, to: comparison.from, cve: '', rel: false })}
					>
						{m.compare.swap}
					</Button>
				{/if}
			</div>
			<CompareCounts
				label={modular ? m.package.scope.base : m.compare.counts}
				groups={base}
				labels={groupLabels}
			/>
		{:else if comparison.kind === 'same'}
			<p class="guide">{m.compare.same}</p>
		{:else if comparison.kind === 'incomplete'}
			<p class="guide">
				{#if modular && comparison.entry}{m.package.scope.base}:{/if}
				{incomplete}
			</p>
		{/if}
	{/if}
</Panel>

{#if comparison.kind === 'ready'}
	{const { base, optional } = $derived(comparison)}
	{#if Object.values(base).some((group) => group.length)}
		<Panel>
			{@render lists(
				base,
				(cve) => onpatch({ cve, rel: false }),
				(vulnerability) => vulnerability.package
			)}
		</Panel>
	{/if}
	{#if optional}
		<Panel>
			<SectionTitle title={m.package.scope.optional} />
			<p class="lead">{m.compare.optionalLead}</p>
			<CompareCounts label={m.package.scope.optional} groups={optional.groups} labels={groupLabels} />
			{#if optional.incomparable.length}
				<p class="lead">{m.compare.incomparable(optional.incomparable.join(', '))}</p>
			{/if}
			{@render lists(
				optional.groups,
				(cve) => onpatch({ cve, rel: true }),
				(vulnerability) => optional.packages.get(vulnerability.id)?.join(', ')
			)}
		</Panel>
	{/if}
{/if}

<Dialog.Root open={Boolean(selected)} onclose={() => onpatch({ cve: '', rel: false })}>
	{#if selected}
		<VulnerabilityPane
			{summary}
			{...selected}
			current={selectedVersion}
			back={{ label: m.compare.open, onclick: () => onpatch({ cve: '', rel: false }) }}
		/>
	{/if}
</Dialog.Root>

<style>
	.top {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-4);
		margin-bottom: var(--space-4);
	}

	.pickers {
		display: grid;
		grid-template-columns: minmax(0, 260px) auto minmax(0, 260px) auto;
		align-items: start;
		justify-content: start;
		gap: var(--space-2) var(--space-3);
	}

	/* 이름표 높이만큼 내려 입력란과 가운데를 맞춘다. */
	.arrow,
	.recommended {
		display: flex;
		align-items: center;
		height: var(--size-control);
		margin-top: calc(var(--font-size-sm) * var(--line-height-base) + var(--space-1));
		color: var(--color-text-subtle);
	}

	.recommended {
		color: var(--color-text);
	}

	.verdict {
		display: grid;
		justify-items: start;
		gap: var(--space-1-5);
		margin: var(--space-6) 0 var(--space-5);
	}

	.headline {
		font-size: var(--font-size-4xl);
		font-weight: var(--font-weight-bold);
		line-height: 1.3;
		letter-spacing: -0.02em;
	}

	.totals {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-0-5) var(--space-2);
		font-size: var(--font-size-lg);
		color: var(--color-text-muted);
	}

	.totals b {
		font-weight: var(--font-weight-semibold);
		color: var(--color-text);
	}

	.exploited {
		font-weight: var(--font-weight-semibold);
		color: var(--color-critical-text);
	}

	.caution,
	.lead {
		color: var(--color-text-muted);
	}

	.lead {
		margin: var(--space-1) 0 var(--space-4);
	}

	.guide {
		margin-top: var(--space-5);
		color: var(--color-text-muted);
	}

	.group + .group {
		margin-top: var(--space-8);
	}

	.lead + .group,
	:global(.table-scroll) + .group {
		margin-top: var(--space-6);
	}

	.flush {
		margin: var(--space-3) calc(-1 * var(--gutter)) 0;
	}

	@media (max-width: 760px) {
		.pickers {
			grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		}

		.recommended {
			grid-column: 1 / -1;
			height: auto;
			margin-top: 0;
		}

		.headline {
			font-size: var(--font-size-3xl);
		}
	}
</style>
