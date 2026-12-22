<!-- 모달 머리. 스크롤되지 않는다. back을 주면 제목 자리에 돌아가기 버튼이 온다. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { useMessages } from '#lib/i18n/index.ts';
	import Icon from '../Icon.svelte';
	import { getDialog } from './context.ts';

	type Props = {
		back?: { label: string; onclick: () => void };
		children?: Snippet;
	};

	let { back, children }: Props = $props();

	const dialog = getDialog();
	const m = useMessages();
</script>

<div class="dialog-header">
	{#if back}
		<button type="button" class="back" onclick={back.onclick}>
			<Icon name="chevronLeft" />{back.label}
		</button>
	{:else}
		<div class="title">{@render children?.()}</div>
	{/if}
	<button type="button" class="close" onclick={dialog.close} aria-label={m.common.close}>
		<Icon name="close" />
	</button>
</div>

<style>
	.dialog-header {
		flex: none;
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: var(--space-4);
		padding: 22px var(--gutter) 18px;
	}

	.title :global(h2) {
		font-size: var(--font-size-2xl);
		letter-spacing: -0.01em;
	}

	.title :global(p) {
		margin-top: var(--space-1);
		color: var(--color-text-muted);
	}

	.title :global(p b) {
		font-weight: var(--font-weight-semibold);
		color: var(--color-text);
	}

	.back {
		display: flex;
		align-items: center;
		gap: var(--space-1-5);
		font-weight: var(--font-weight-semibold);
		color: var(--color-text-secondary);
		min-height: 28px;
	}

	.back:hover {
		color: var(--color-text);
	}

	.close {
		flex: none;
		width: 36px;
		height: 36px;
		margin: -6px -8px 0 0;
		border-radius: var(--radius-md);
		display: grid;
		place-items: center;
		color: var(--color-text-subtle);
	}

	.close:hover {
		background: var(--color-surface-sunken);
		color: var(--color-text);
	}

	@media (max-width: 760px) {
		.dialog-header {
			padding-block: 18px 14px;
		}
	}
</style>
