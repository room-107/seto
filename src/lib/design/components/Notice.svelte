<!-- 한 일의 결과를 화면 아래에 잠깐 알린다. 화면에 하나 두고 show()로 띄운다. -->
<script lang="ts">
	const SHOWN_MS = 2000;

	let text = $state('');
	let timer: ReturnType<typeof setTimeout> | undefined;

	export function show(message: string) {
		text = message;
		clearTimeout(timer);
		timer = setTimeout(() => (text = ''), SHOWN_MS);
	}
</script>

<span class="notice" role="status">{#if text}{text}{/if}</span>

<style>
	.notice {
		position: fixed;
		z-index: 30;
		left: 50%;
		bottom: var(--space-6);
		transform: translateX(-50%);
		width: max-content;
		max-width: calc(100vw - 16px);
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
