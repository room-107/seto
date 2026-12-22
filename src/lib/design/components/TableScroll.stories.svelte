<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import { compare } from 'semver';
	import { expect } from 'storybook/test';
	import { formatCvss, formatEpss } from '#lib/format.ts';
	import { brandIcons, packageRows, versionRows, type VersionRow } from '../docs/fixtures.ts';
	import Checkbox from './Checkbox.svelte';
	import Icon from './Icon.svelte';
	import PackageLogo from './PackageLogo.svelte';
	import Panel from './Panel.svelte';
	import SearchField from './SearchField.svelte';
	import SeverityBadge from './SeverityBadge.svelte';
	import SortHeader, { type SortDirection } from './SortHeader.svelte';
	import TableScroll from './TableScroll.svelte';
	import Toolbar from './Toolbar.svelte';

	type SortKey = 'version' | 'released' | 'total' | 'cvss' | 'epss';

	const COMPARATORS: Record<SortKey, (a: VersionRow, b: VersionRow) => number> = {
		version: (a, b) => compare(a.version, b.version),
		released: (a, b) => a.released.localeCompare(b.released),
		total: (a, b) => a.total - b.total,
		cvss: (a, b) => (a.cvss ?? -1) - (b.cvss ?? -1),
		epss: (a, b) => (a.epss ?? -1) - (b.epss ?? -1)
	};

	const { Story } = preview.meta({
		title: 'Components/TableScroll',
		component: TableScroll,
		tags: ['autodocs'],
		parameters: { layout: 'fullscreen' }
	});
</script>

<script lang="ts">
	let sort = $state<{ key: SortKey; direction: SortDirection }>();
	let query = $state('');
	let prerelease = $state(false);

	const rows = $derived.by(() => {
		const visible = versionRows.filter(
			(row) => (prerelease || !row.prerelease) && row.version.includes(query.trim())
		);
		if (!sort) return visible;
		const { key, direction } = sort;
		const sign = direction === 'ascending' ? 1 : -1;
		return visible.toSorted((a, b) => sign * COMPARATORS[key](a, b));
	});

	function directionOf(key: SortKey): SortDirection | undefined {
		return sort?.key === key ? sort.direction : undefined;
	}

	function toggleSort(key: SortKey) {
		const current = directionOf(key);
		if (!current) sort = { key, direction: 'descending' };
		else if (current === 'descending') sort = { key, direction: 'ascending' };
		else sort = undefined;
	}
</script>

{#snippet versionLabel(version: string)}
	{#if version.includes('-')}
		{version.slice(0, version.indexOf('-'))}<span class="subline"
			>{version.slice(version.indexOf('-') + 1)}</span
		>
	{:else}
		{version}
	{/if}
{/snippet}

{#snippet count(value: number)}
	{#if value}{value}{:else}<span class="faint">0</span>{/if}
{/snippet}

{#snippet score(text: string | undefined)}
	{#if text}{text}{:else}<span class="faint">-</span>{/if}
{/snippet}

<Story
	name="Version table"
	play={async ({ canvas, userEvent }) => {
		const header = canvas.getByRole('columnheader', { name: /전체/ });
		await userEvent.click(canvas.getByRole('button', { name: '전체' }));
		await expect(header).toHaveAttribute('aria-sort', 'descending');
		const firstRow = canvas.getAllByRole('row')[1];
		await expect(firstRow).toHaveTextContent('16.0.0');
		await expect(firstRow).toHaveTextContent('45');
	}}
>
	{#snippet template()}
		<div class="container page">
			<Panel>
				<Toolbar title="버전" count={rows.length}>
					<SearchField label="버전" value={query} oninput={(value) => (query = value)} />
					<Checkbox checked={prerelease} onchange={(checked) => (prerelease = checked)}>
						프리릴리스
					</Checkbox>
				</Toolbar>
				<TableScroll label="next 버전별 취약점">
					<thead>
						<tr>
							<SortHeader
								class="key"
								label="버전"
								direction={directionOf('version')}
								onsort={() => toggleSort('version')}
							/>
							<SortHeader
								label="출시일"
								direction={directionOf('released')}
								onsort={() => toggleSort('released')}
							/>
							<th>최고 심각도</th>
							<SortHeader
								class="num"
								label="전체"
								direction={directionOf('total')}
								onsort={() => toggleSort('total')}
							/>
							<th class="num">Critical</th>
							<th class="num">High</th>
							<th class="num">Moderate</th>
							<th class="num">Low</th>
							<SortHeader
								class="num"
								label="최고 CVSS"
								direction={directionOf('cvss')}
								onsort={() => toggleSort('cvss')}
							/>
							<SortHeader
								class="num"
								label="최고 EPSS"
								direction={directionOf('epss')}
								onsort={() => toggleSort('epss')}
							/>
							<th>안전한 버전</th>
							<th><span class="sr-only">열기</span></th>
						</tr>
					</thead>
					<tbody>
						{#each rows as row (row.version)}
							<tr class={{ clickable: row.total > 0 }}>
								<td class="key">
									{#if row.total}
										<button
											type="button"
											class="row-action"
											aria-label="{row.version} 취약점 {row.total}건 보기"
										>
											{@render versionLabel(row.version)}
										</button>
									{:else}
										{@render versionLabel(row.version)}
									{/if}
								</td>
								<td>{row.released}</td>
								<td><SeverityBadge level={row.top} /></td>
								<td class="num strong">{@render count(row.total)}</td>
								<td class="num">{@render count(row.critical)}</td>
								<td class="num">{@render count(row.high)}</td>
								<td class="num">{@render count(row.moderate)}</td>
								<td class="num">{@render count(row.low)}</td>
								<td class="num strong">
									{@render score(row.cvss === undefined ? undefined : formatCvss(row.cvss))}
								</td>
								<td class="num strong">
									{@render score(row.epss === undefined ? undefined : formatEpss(row.epss, '0.1% 미만'))}
								</td>
								<td>
									{#if !row.total}
										<span class="faint">-</span>
									{:else if row.safe}
										<span class="strong">{row.safe}</span>
									{:else}
										<span class="muted">같은 메이저에 없음</span>
										{#if row.nextMajor}
											<span class="subline">
												상위 메이저 <span class="strong">{row.nextMajor}</span>
											</span>
										{/if}
									{/if}
								</td>
								<td class="chevron">
									{#if row.total}<Icon name="chevronRight" />{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</TableScroll>
			</Panel>
		</div>
	{/snippet}
</Story>

<Story name="Package list" asChild>
	<div class="container page">
		<Panel>
			<Toolbar title="패키지" count={packageRows.length} />
			<TableScroll label="패키지 목록">
				<thead>
					<tr>
						<th class="key">패키지</th>
						<th>최신 정식 버전</th>
						<th>출시일</th>
						<th>최신 버전 상태</th>
						<th class="num">등록된 취약점</th>
					</tr>
				</thead>
				<tbody>
					{#each packageRows as row (row.name)}
						<tr>
							<td class="key">
								<div class="package">
									<PackageLogo icon={brandIcons[row.name]} />
									<div>
										<a href="#{row.name}">{row.name}</a>
										<span class="subline">{row.category}</span>
									</div>
								</div>
							</td>
							<td class="strong">{row.latest}</td>
							<td>{row.released}</td>
							<td>
								<SeverityBadge level={row.latestTop} />
								{#if row.latestCount}<span class="muted">{row.latestCount}건</span>{/if}
							</td>
							<td class="num">{row.total}</td>
						</tr>
					{/each}
				</tbody>
			</TableScroll>
		</Panel>
	</div>
</Story>

<style>
	.page {
		padding-block: var(--space-6);
	}

	.package {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	@media (max-width: 760px) {
		.package {
			gap: 9px;
		}
	}
</style>
