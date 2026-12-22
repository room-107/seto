<!-- 모달 바닥. 스크롤되지 않는다. 버튼이나 링크를 둔다. -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = { children: Snippet };

	let { children }: Props = $props();
</script>

<div class="dialog-footer">
	{@render children()}
</div>

<style>
	.dialog-footer {
		flex: none;
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		align-items: center;
		padding: var(--space-3-5) var(--gutter);
		border-top: 1px solid var(--color-border);
	}
</style>
