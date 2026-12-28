<script lang="ts">
	import type { BrandIconRef, RelatedPackage } from '#lib/data/types.ts';
	import { Icon, PackageLogo, SeverityBadge, TableScroll } from 'room-107-design-system';
	import { useMessages } from '#lib/i18n/index.ts';
	import { summarize } from '#lib/view/versions.ts';
	import { statCells } from './cells.svelte';

	type Props = {
		related: RelatedPackage[];
		icon?: BrandIconRef;
		onopen: (name: string) => void;
	};

	let { related, icon, onopen }: Props = $props();

	const m = useMessages();
	const columns = m.package.columns;
</script>

<TableScroll label={m.package.related.title}>
	<thead>
		<tr>
			<th class="key">{m.package.related.package}</th>
			<th>{m.package.latest}</th>
			<th>{m.package.related.status}</th>
			<th class="num">{m.package.related.total}</th>
			<th class="num">Critical</th>
			<th class="num">High</th>
			<th class="num">Moderate</th>
			<th class="num">Low</th>
			<th class="num">{columns.cvss}</th>
			<th class="num">{columns.epss}</th>
			<th><span class="sr-only">{m.common.open}</span></th>
		</tr>
	</thead>
	<tbody>
		{#each related as pkg (pkg.name)}
			{@render line(pkg, pkg.vulnerabilities.length)}
		{/each}
	</tbody>
</TableScroll>

{#snippet line(pkg: RelatedPackage, total: number)}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (키보드는 행 안의 버튼으로 연다) -->
	<tr
		class={{ clickable: total > 0 }}
		onclick={() => {
			if (total && !String(getSelection())) onopen(pkg.name);
		}}
	>
		<td class="key">
			<div class="package">
				<PackageLogo {icon} />
				{#if total}
					<button type="button" class="row-action" aria-label={m.package.related.open(pkg.name, total)}>
						{pkg.name}
					</button>
				{:else}
					{pkg.name}
				{/if}
			</div>
		</td>
		<td class="strong">{pkg.latest ?? '-'}</td>
		<td>
			{#if pkg.latestCount}{m.package.related.latestAffected(pkg.latestCount)}{:else}<SeverityBadge level="none" />{/if}
		</td>
		{@render statCells(total, summarize(pkg.vulnerabilities), m.common.epssBelow)}
		<td class="chevron">{#if total}<Icon name="chevronRight" />{/if}</td>
	</tr>
{/snippet}

<style>
	.package {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	@media (max-width: 760px) {
		.package {
			gap: var(--space-2);
		}
	}
</style>
