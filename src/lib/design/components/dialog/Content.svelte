<!-- 모달 본문. 내용이 길면 이 영역만 스크롤된다. flush는 표처럼 가장자리까지 닿는 내용에 쓴다. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';

	type Props = {
		flush?: boolean;
		/** 스크롤 영역에 붙인다. 스크롤 위치를 되돌릴 때 쓴다. */
		attach?: Attachment<HTMLElement>;
		children: Snippet;
	};

	let { flush = false, attach, children }: Props = $props();
</script>

<!-- svelte-ignore a11y_autofocus (모달이 열리면 본문을 바로 키보드로 넘길 수 있어야 한다) -->
<div class={['dialog-content', { flush }]} tabindex="-1" autofocus {@attach attach}>
	{@render children()}
</div>

<style>
	.dialog-content {
		flex: 1 1 auto;
		min-height: 0;
		overflow: auto;
		overscroll-behavior: contain;
		outline: 0;
	}

	.dialog-content:not(.flush) {
		padding: var(--space-6) var(--gutter) var(--space-4);
	}

	:global(.dialog-header) + .dialog-content:not(.flush) {
		padding-top: 0;
	}

	.dialog-content :global(h2) {
		margin: var(--space-3) 0 var(--space-0-5);
		font-size: var(--font-size-3xl);
		letter-spacing: -0.01em;
	}

	.dialog-content :global(h3) {
		font-size: var(--font-size-lg);
		font-weight: var(--font-weight-semibold);
		line-height: 1.5;
		margin-bottom: var(--space-3);
		word-break: normal;
	}

	.dialog-content :global(h4) {
		font-size: var(--font-size-control);
		font-weight: var(--font-weight-semibold);
		margin: var(--space-6) 0 var(--space-2);
	}

	.dialog-content :global(p) {
		color: var(--color-text-muted);
		line-height: 1.6;
		word-break: normal;
	}
</style>
