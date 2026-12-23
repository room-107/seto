<!-- 모달 바닥. 스크롤되지 않는다. 버튼이나 링크를 둔다. -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		/** 버튼을 오른쪽 끝에 모은다. */
		end?: boolean;
		children: Snippet;
	};

	let { end = false, children }: Props = $props();
</script>

<div class={['dialog-footer', { end }]}>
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

	.end {
		justify-content: flex-end;
	}
</style>
