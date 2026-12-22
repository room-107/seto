<script lang="ts">
	import '#lib/design/index.css';
	import favicon from '#lib/assets/favicon.svg';
	import { SITE_VERIFICATIONS } from '#lib/site.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" type="image/svg+xml" href={favicon} />
	<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
	<meta name="theme-color" content="#fafafa" />
	{#each Object.entries(SITE_VERIFICATIONS) as [name, content] (name)}
		<meta {name} {content} />
	{/each}
</svelte:head>

{@render children()}
