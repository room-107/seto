<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		variant?: 'outline' | 'text';
		href?: string;
		external?: boolean;
		onclick?: (event: MouseEvent) => void;
		children: Snippet;
	};

	let { variant = 'outline', href, external = false, onclick, children }: Props = $props();

	const className = $derived(variant === 'outline' ? 'control' : 'text');
</script>

{#if href}
	<a
		class={className}
		{href}
		target={external ? '_blank' : undefined}
		rel={external ? 'noopener' : undefined}
		{onclick}
	>
		{@render children()}
	</a>
{:else}
	<button type="button" class={className} {onclick}>
		{@render children()}
	</button>
{/if}

<style>
	a.control {
		text-decoration: none;
	}

	.text {
		font-weight: var(--font-weight-semibold);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
</style>
