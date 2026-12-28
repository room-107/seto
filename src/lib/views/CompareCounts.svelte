<!-- 두 버전의 취약점을 해결, 남음, 새로 걸림으로 나눈 건수 표. -->
<script lang="ts">
	import type { Vulnerability } from '#lib/data/types.ts';
	import { TableScroll } from 'room-107-design-system';
	import { useMessages } from '#lib/i18n/index.ts';
	import { GROUP_KEYS, groupStats, type GroupKey, type Groups } from '#lib/view/compare.ts';
	import { count } from './cells.svelte';

	type Props = {
		/** 표의 이름이자 첫 칸의 머리글. */
		label: string;
		groups: Groups<Vulnerability>;
		labels: Record<GroupKey, string>;
	};

	let { label, groups, labels }: Props = $props();

	const m = useMessages();

	const rows = $derived(GROUP_KEYS.map((key) => ({ key, ...groupStats(groups[key]) })));
	/** 심각도가 없는 취약점이 있을 때만 칸을 둔다. 없으면 심각도별 건수의 합이 전체와 같다. */
	const withUnknown = $derived(rows.some((row) => row.unknown));
</script>

<TableScroll {label}>
	<thead>
		<tr>
			<th class="key">{label}</th>
			<th class="num">{m.package.columns.total}</th>
			<th class="num">{m.compare.exploited}</th>
			<th class="num">{m.severity.critical}</th>
			<th class="num">{m.severity.high}</th>
			<th class="num">{m.severity.moderate}</th>
			<th class="num">{m.severity.low}</th>
			{#if withUnknown}<th class="num">{m.severity.unknown}</th>{/if}
		</tr>
	</thead>
	<tbody>
		{#each rows as row (row.key)}
			<tr data-group={row.key}>
				<td class="key">{labels[row.key]}</td>
				<td class="num strong">{@render count(row.total)}</td>
				<td class={['num', { exploited: row.exploited }]}>{@render count(row.exploited)}</td>
				<td class="num">{@render count(row.counts.critical)}</td>
				<td class="num">{@render count(row.counts.high)}</td>
				<td class="num">{@render count(row.counts.moderate)}</td>
				<td class="num">{@render count(row.counts.low)}</td>
				{#if withUnknown}<td class="num">{@render count(row.unknown)}</td>{/if}
			</tr>
		{/each}
	</tbody>
</TableScroll>

<style>
	tr .exploited {
		font-weight: var(--font-weight-semibold);
		color: var(--color-critical-text);
	}
</style>
