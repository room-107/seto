<!--
	조건에 맞는 것이 없을 때의 안내. 그림을 주면 문구 위에 놓는다.
	부모가 세로로 늘어나는 칸이면 남은 높이를 차지하고 한가운데에 놓인다.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		message: string;
		/** 문구 위에 놓을 그림의 주소. 뜻은 문구가 전하므로 그림은 읽어 주지 않는다. */
		image?: string;
		children?: Snippet;
	};

	let { message, image, children }: Props = $props();
</script>

<div class="empty">
	{#if image}<img src={image} alt="" width="280" height="196" />{/if}
	<p>{message}</p>
	{@render children?.()}
</div>

<style>
	.empty {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding: 56px var(--space-5);
		text-align: center;
		color: var(--color-text-muted);
		border-top: 1px solid var(--color-border);
	}

	img {
		width: min(280px, 70%);
		height: auto;
		margin-bottom: var(--space-4);
		filter: var(--filter-illustration);
	}

	p {
		margin: 0 0 var(--space-2-5);
	}
</style>
