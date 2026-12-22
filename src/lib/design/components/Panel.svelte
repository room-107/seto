<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		tag?: 'section' | 'div';
		variant?: 'default' | 'notice';
		id?: string;
		/** 세로로 늘어나는 부모 안에서 남은 높이를 차지한다. 안의 내용도 세로로 놓인다. */
		fill?: boolean;
		children: Snippet;
	};

	let { tag = 'section', variant = 'default', id, fill = false, children }: Props = $props();
</script>

<svelte:element this={tag} {id} class={['panel', { notice: variant === 'notice', fill }]}>
	{@render children()}
</svelte:element>

<style>
	.panel {
		background: var(--color-surface);
		border-radius: var(--radius-xl);
		box-shadow: var(--shadow-panel);
		padding: var(--panel-padding-block) var(--gutter);
		margin-bottom: var(--space-2-5);
	}

	.fill {
		flex: 1;
		display: flex;
		flex-direction: column;
	}

	.notice {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2) var(--space-4);
		align-items: center;
		justify-content: space-between;
		color: var(--color-text-secondary);
		padding-block: var(--space-3-5);
	}
</style>
