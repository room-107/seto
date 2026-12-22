<script lang="ts">
	import type { Snippet } from 'svelte';
	import SectionTitle from './SectionTitle.svelte';

	type Props = {
		title: string;
		count?: number;
		children?: Snippet;
	};

	let { title, count, children }: Props = $props();
</script>

<div class="toolbar">
	<div class="title"><SectionTitle {title} {count} /></div>
	{@render children?.()}
</div>

<style>
	.toolbar {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2-5);
		align-items: center;
		margin-bottom: var(--space-4);
	}

	.title {
		margin-right: auto;
	}

	@media (max-width: 760px) {
		.title {
			flex-basis: 100%;
		}
	}
</style>
