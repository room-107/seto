<!--
	모달. 넓은 화면에서는 가운데, 좁은 화면에서는 아래에서 올라오는 시트로 열린다.
	안에는 Header, Content, Footer를 필요한 것만 넣는다. 길어지면 Content만 스크롤된다.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { setDialog } from './context.ts';

	type Props = {
		open: boolean;
		onclose: () => void;
		/** 입력 몇 칸이나 짧은 안내만 담는 좁은 모달. */
		narrow?: boolean;
		/** 내용이 늘어도 모달의 높이가 바뀌지 않게 한다. */
		tall?: boolean;
		children: Snippet;
	};

	let { open, onclose, narrow = false, tall = false, children }: Props = $props();

	const titleId = $props.id();

	setDialog({ titleId, close: () => onclose() });

	const syncOpen: Attachment<HTMLDialogElement> = (dialog) => {
		if (open && !dialog.open) dialog.showModal();
		if (!open && dialog.open) dialog.close();
	};
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions (키보드는 Esc의 cancel 이벤트로 닫는다) -->
<dialog
	class={{ narrow, tall }}
	aria-labelledby={titleId}
	{@attach syncOpen}
	oncancel={(event) => {
		event.preventDefault();
		onclose();
	}}
	onclick={(event) => {
		if (event.target === event.currentTarget) onclose();
	}}
>
	{#if open}
		{@render children()}
	{/if}
</dialog>

<style>
	dialog {
		border: 0;
		padding: 0;
		margin: auto;
		width: min(720px, calc(100vw - 32px));
		max-height: min(780px, calc(100dvh - 48px));
		border-radius: var(--radius-xl);
		color: var(--color-text);
		background: var(--color-surface);
		overflow: hidden;
		box-shadow: var(--shadow-dialog);
	}

	.narrow {
		width: min(540px, calc(100vw - 32px));
	}

	.tall {
		height: min(560px, calc(100dvh - 48px));
	}

	dialog[open] {
		display: flex;
		flex-direction: column;
	}

	dialog::backdrop {
		background: var(--color-backdrop);
	}

	@media (max-width: 760px) {
		dialog,
		.narrow {
			margin: auto 0 0;
			width: 100vw;
			max-width: none;
			max-height: 88dvh;
			border-radius: var(--radius-2xl) var(--radius-2xl) 0 0;
		}

		.tall {
			height: 88dvh;
		}
	}

	@media (prefers-reduced-motion: no-preference) {
		dialog[open] {
			animation: rise var(--motion-enter);
		}

		@keyframes rise {
			from {
				transform: translateY(16px);
				opacity: 0;
			}
		}
	}
</style>
