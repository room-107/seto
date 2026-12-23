<!--
	마우스를 올리거나 키보드로 초점을 옮기면 짧은 설명을 띄운다.
	설명은 맨 위 층(popover)에 그려서 스크롤 영역이나 모달에 잘리지 않는다.

	trigger를 주지 않으면 children을 초점을 받는 글자로 감싼다(표 머리글 글자 등).
	이미 초점을 받는 요소(버튼)에 붙일 때는 trigger로 받아 그 요소에 aria-describedby를 단다.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';

	type Props = {
		/** 짧은 설명. 묶음 목록처럼 모양이 있는 설명은 content로 준다. */
		text?: string;
		content?: Snippet;
		/** 감쌀 글자. */
		children?: Snippet;
		/** 직접 그리는 트리거. 받은 id를 aria-describedby에 넣는다. */
		trigger?: Snippet<[describedBy: string]>;
	};

	let { text, content, children, trigger }: Props = $props();

	const id = $props.id();
	const GAP = 6;
	const EDGE = 8;

	let anchor: HTMLElement | undefined;
	let bubble: HTMLElement | undefined;

	const bindAnchor: Attachment<HTMLElement> = (element) => {
		anchor = element;
	};
	const bindBubble: Attachment<HTMLElement> = (element) => {
		bubble = element;
	};

	/** 트리거 아래 가운데에 두고, 화면 밖으로 나가면 안쪽으로 밀거나 위로 올린다. */
	function show() {
		if (!anchor || !bubble || bubble.matches(':popover-open')) return;
		bubble.showPopover();
		const target = anchor.getBoundingClientRect();
		const { width, height } = bubble.getBoundingClientRect();
		const left = Math.min(
			Math.max(EDGE, target.left + target.width / 2 - width / 2),
			innerWidth - width - EDGE
		);
		const below = target.bottom + GAP;
		const top = below + height > innerHeight - EDGE ? target.top - GAP - height : below;
		bubble.style.left = `${left}px`;
		bubble.style.top = `${top}px`;
	}

	function hide() {
		if (bubble?.matches(':popover-open')) bubble.hidePopover();
	}

	/** 손가락은 떼는 순간 벗어난 것으로 친다. 그때 닫으면 읽을 틈이 없어 다른 곳을 누를 때 닫는다. */
	function leave(event: PointerEvent) {
		if (event.pointerType !== 'touch') hide();
	}

	function dismiss(event: PointerEvent) {
		if (event.pointerType === 'touch' && !anchor?.contains(event.target as Node)) hide();
	}
</script>

<svelte:document onpointerdown={dismiss} />

<!-- svelte-ignore a11y_no_static_element_interactions (마우스와 초점 이벤트로 설명을 띄울 뿐, 동작은 없다) -->
<span
	class="anchor"
	{@attach bindAnchor}
	onpointerenter={show}
	onpointerleave={leave}
	onfocusin={show}
	onfocusout={hide}
	onkeydown={(event) => {
		if (event.key === 'Escape') hide();
	}}
>
	{#if trigger}
		{@render trigger(id)}
	{:else}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex (키보드로도 설명을 볼 수 있게 초점을 받는다) -->
		<span class="text" tabindex="0" aria-describedby={id}>{@render children?.()}</span>
	{/if}
</span>
<span {id} class={['bubble', { wide: content }]} role="tooltip" popover="manual" {@attach bindBubble}>
	{#if content}{@render content()}{:else}{text}{/if}
</span>

<style>
	.anchor {
		display: inline-flex;
	}

	.text {
		cursor: help;
		text-decoration: underline dotted var(--color-text-faint);
		text-underline-offset: 3px;
	}

	.bubble {
		position: fixed;
		inset: auto;
		margin: 0;
		/* 설명은 한 줄로 짧게 쓴다. 화면보다 길면 그때만 줄을 바꾼다. */
		width: max-content;
		max-width: calc(100vw - 16px);
		padding: var(--space-1-5) var(--space-2-5);
		border: 0;
		border-radius: var(--radius-sm);
		background: var(--color-accent);
		color: var(--color-on-accent);
		font-size: var(--font-size-sm);
		font-weight: var(--font-weight-medium);
		line-height: 1.45;
		text-align: left;
		white-space: normal;
		box-shadow: var(--shadow-dialog);
		pointer-events: none;
	}

	.wide {
		max-width: min(420px, calc(100vw - 16px));
	}
</style>
