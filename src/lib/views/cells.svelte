<!-- 여러 표가 같이 쓰는 칸. 숫자는 0과 빈 값을 흐리게 적는다. -->
<script lang="ts" module>
	import type { Snippet } from 'svelte';
	import { formatCvss, formatEpss } from '#lib/format.ts';
	import { nameParts, segments } from '#lib/view/packages.ts';
	import type { VulnerabilityStats } from '#lib/view/versions.ts';

	export { breakable, count, cvss, epss, statCells, unassessedCells, wrappable };
</script>

<!-- 긴 패키지 이름. 단어 가운데가 아니라 구분자 뒤에서 줄을 바꾼다. -->
{#snippet breakable(name: string)}
	{#each nameParts(name) as part (part.at)}{#if part.at}<wbr />{/if}{part.text}{/each}
{/snippet}

<!-- 길이를 알 수 없는 이름과 파일 경로. 자리가 모자랄 때만 구분자 뒤에서 줄을 바꾼다. -->
{#snippet wrappable(text: string)}
	{#each segments(text) as part (part.at)}{#if part.at}<wbr />{/if}{part.text}{/each}
{/snippet}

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

{#snippet blank()}
	<td class="num"><span class="faint">-</span></td>
{/snippet}

<!-- statCells와 같은 칸. 평가되지 않아 건수를 알 수 없는 줄이라 0 대신 빈 값으로 적는다. -->
{#snippet unassessedCells(afterTotal?: Snippet)}
	{@render blank()}
	{@render afterTotal?.()}
	{@render blank()}
	{@render blank()}
	{@render blank()}
	{@render blank()}
	{@render blank()}
	{@render blank()}
{/snippet}

{#snippet statCells(total: number, stats: VulnerabilityStats, epssBelow: string, afterTotal?: Snippet)}
	<td class="num strong">{@render count(total)}</td>
	{@render afterTotal?.()}
	<td class="num">{@render count(stats.counts.critical)}</td>
	<td class="num">{@render count(stats.counts.high)}</td>
	<td class="num">{@render count(stats.counts.moderate)}</td>
	<td class="num">{@render count(stats.counts.low)}</td>
	<td class="num strong">{@render cvss(stats.cvss)}</td>
	<td class="num strong">{@render epss(stats.epss, epssBelow)}</td>
{/snippet}
