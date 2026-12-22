<!-- 표의 숫자 칸. 0과 빈 값은 흐리게 적는다. -->
<script lang="ts" module>
	import { formatCvss, formatEpss } from '#lib/format.ts';
	import type { VulnerabilityStats } from '#lib/view/versions.ts';

	export { count, cvss, epss, statCells };
</script>

{#snippet count(value: number)}
	{#if value}{value}{:else}<span class="faint">0</span>{/if}
{/snippet}

{#snippet cvss(score: number | undefined)}
	{#if score === undefined}<span class="faint">-</span>{:else}{formatCvss(score)}{/if}
{/snippet}

{#snippet epss(probability: number | undefined, below: string)}
	{#if probability === undefined}
		<span class="faint">-</span>
	{:else}
		{formatEpss(probability, below)}
	{/if}
{/snippet}

{#snippet statCells(total: number, stats: VulnerabilityStats, epssBelow: string)}
	<td class="num strong">{@render count(total)}</td>
	<td class="num">{@render count(stats.counts.critical)}</td>
	<td class="num">{@render count(stats.counts.high)}</td>
	<td class="num">{@render count(stats.counts.moderate)}</td>
	<td class="num">{@render count(stats.counts.low)}</td>
	<td class="num strong">{@render cvss(stats.cvss)}</td>
	<td class="num strong">{@render epss(stats.epss, epssBelow)}</td>
{/snippet}
