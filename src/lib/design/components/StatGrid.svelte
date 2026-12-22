<!-- 이름과 값을 나란히 놓는 칸. 넓은 화면은 한 줄, 좁은 화면은 두 줄이다. -->
<script lang="ts" module>
	import type { Snippet } from 'svelte';

	export type Stat = { label: string; value: Snippet; note?: string };
</script>

<script lang="ts">
	type Props = { stats: Stat[] };

	let { stats }: Props = $props();
</script>

<dl>
	{#each stats as stat (stat.label)}
		<div>
			<dt>{stat.label}</dt>
			<dd>
				{@render stat.value()}
				{#if stat.note}<small>{stat.note}</small>{/if}
			</dd>
		</div>
	{/each}
</dl>

<style>
	dl {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		margin-bottom: var(--space-4);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-lg);
	}

	div {
		padding: 11px var(--space-3-5);
	}

	div + div {
		border-left: 1px solid var(--color-border);
	}

	dt {
		font-size: var(--font-size-sm);
		color: var(--color-text-muted);
	}

	dd {
		margin-top: 3px;
		font-weight: var(--font-weight-bold);
		font-size: var(--font-size-lg);
	}

	small {
		display: block;
		font-size: var(--font-size-xs);
		font-weight: var(--font-weight-medium);
		color: var(--color-text-muted);
	}

	@media (max-width: 760px) {
		dl {
			grid-template-columns: 1fr 1fr;
		}

		div:nth-child(3) {
			border-left: 0;
		}

		div:nth-child(n + 3) {
			border-top: 1px solid var(--color-border);
		}
	}
</style>
