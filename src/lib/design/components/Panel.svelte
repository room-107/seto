<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		tag?: 'section' | 'div';
		variant?: 'default' | 'notice';
		id?: string;
		children: Snippet;
	};

	let { tag = 'section', variant = 'default', id, children }: Props = $props();
</script>

<svelte:element this={tag} {id} class={['panel', { notice: variant === 'notice' }]}>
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
