<script lang="ts">
	import type { Snippet } from 'svelte';
	import SectionTitle from './SectionTitle.svelte';

	type Props = {
		title: string;
		count?: number;
		/** 좁은 화면에서도 제목과 버튼을 한 줄에 둔다. 버튼이 하나일 때 쓴다. */
		inline?: boolean;
		children?: Snippet;
	};

	let { title, count, inline = false, children }: Props = $props();
</script>

<div class="toolbar">
	<div class={['title', { inline }]}><SectionTitle {title} {count} /></div>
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
		.title:not(.inline) {
			flex-basis: 100%;
		}
	}
</style>
