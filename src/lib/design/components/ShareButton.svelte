<!--
	지금 주소를 나누는 버튼. 휴대폰처럼 손가락으로 쓰는 기기에서는 기기의 공유 창을 열고,
	그 밖에서는 주소를 복사한 뒤 잠깐 알려준다.
-->
<script lang="ts">
	import Icon from './Icon.svelte';

	type Props = {
		label: string;
		/** 복사했을 때 잠깐 보여주는 말. */
		copiedLabel: string;
		/** 공유 창에 넘길 제목. */
		title?: string;
		/** 나눌 주소. 없으면 지금 주소다. */
		url?: () => string;
		/** 좁은 화면에서 글자를 숨기고 아이콘만 둔다. */
		compact?: boolean;
	};

	let { label, copiedLabel, title, url = () => location.href, compact = false }: Props = $props();

	const NOTICE_MS = 2000;

	let copied = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	async function share() {
		const target = url();
		const touch = matchMedia('(pointer: coarse)').matches;
		if (touch && navigator.share) {
			try {
				await navigator.share({ title, url: target });
				return;
			} catch (error) {
				// 사용자가 공유 창을 닫으면 아무것도 하지 않는다.
				if (error instanceof DOMException && error.name === 'AbortError') return;
			}
		}
		await navigator.clipboard.writeText(target);
		copied = true;
		clearTimeout(timer);
		timer = setTimeout(() => (copied = false), NOTICE_MS);
	}
</script>

<button type="button" class="control" aria-label={compact ? label : undefined} onclick={share}>
	<Icon name="share" />
	<span class={{ compact }}>{label}</span>
</button>
<span class="notice" role="status">{#if copied}{copiedLabel}{/if}</span>

<style>
	button {
		color: var(--color-text-secondary);
	}

	@media (max-width: 760px) {
		.compact {
			display: none;
		}
	}

	.notice {
		position: fixed;
		z-index: 30;
		left: 50%;
		bottom: var(--space-6);
		transform: translateX(-50%);
		padding: var(--space-2-5) var(--space-4);
		border-radius: var(--radius-pill);
		background: var(--color-accent);
		color: var(--color-on-accent);
		font-size: var(--font-size-md);
		font-weight: var(--font-weight-semibold);
		box-shadow: var(--shadow-dialog);
		pointer-events: none;
	}

	/* 화면 읽기 프로그램이 알림을 놓치지 않게, 비어 있을 때도 자리는 두고 보이지만 않게 한다. */
	.notice:empty {
		opacity: 0;
	}
</style>
