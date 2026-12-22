<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		message: string;
		children?: Snippet;
	};

	let { message, children }: Props = $props();
</script>

<div class="empty">
	<p>{message}</p>
	{@render children?.()}
</div>

<style>
	.empty {
		padding: 56px var(--space-5);
		text-align: center;
		color: var(--color-text-muted);
		border-top: 1px solid var(--color-border);
	}

	p {
		margin: 0 0 var(--space-2-5);
	}
</style>
