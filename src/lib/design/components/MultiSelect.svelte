<!--
	여러 항목을 따로 켜고 끄는 선택 상자. 모양과 키보드 조작은 Select와 같다.
	항목 앞의 체크 상자로 켜진 것을 보여준다. 항목을 눌러도 목록은 열려 있고, 버튼에는 이름과 켜진 항목 수를 적는다.
-->
<script lang="ts" module>
	export type MultiSelectOption<T extends string = string> = {
		value: T;
		label: string;
	};
</script>

<script lang="ts" generics="T extends string">
	import type { Attachment } from 'svelte/attachments';
	import Icon from './Icon.svelte';

	type Props = {
		label: string;
		options: MultiSelectOption<T>[];
		/** 켜진 항목의 값. */
		values: T[];
		/** 바뀐 뒤 켜진 값을 항목 순서대로 준다. */
		onchange: (values: T[]) => void;
		/** 목록을 버튼의 어느 끝에 맞춰 열지. 줄의 오른쪽 끝에 놓을 때는 end로 둔다. */
		align?: 'start' | 'end';
	};

	let { label, options, values, onchange, align = 'start' }: Props = $props();

	const id = $props.id();

	let open = $state(false);
	let active = $state(0);

	const count = $derived(options.filter((option) => values.includes(option.value)).length);

	function show() {
		active = 0;
		open = true;
	}

	function toggle(index: number) {
		const target = options[index];
		if (!target) return;
		onchange(
			options
				.filter((option) => (option.value === target.value) !== values.includes(option.value))
				.map((option) => option.value)
		);
	}

	const MOVES: Record<string, (current: number, last: number) => number> = {
		ArrowDown: (current, last) => Math.min(current + 1, last),
		ArrowUp: (current) => Math.max(current - 1, 0),
		Home: () => 0,
		End: (_, last) => last
	};

	function onkeydown(event: KeyboardEvent) {
		const { key } = event;
		if (!open) {
			if (key in MOVES || key === 'Enter' || key === ' ') {
				event.preventDefault();
				show();
			}
			return;
		}
		if (key in MOVES) {
			event.preventDefault();
			active = MOVES[key](active, options.length - 1);
		} else if (key === 'Enter' || key === ' ') {
			event.preventDefault();
			toggle(active);
		} else if (key === 'Escape') {
			// 모달 안에서 쓸 때 목록만 닫고 모달은 두도록 여기서 멈춘다.
			event.preventDefault();
			event.stopPropagation();
			open = false;
		}
	}

	const revealActive: Attachment<HTMLElement> = (list) => {
		list.children[active]?.scrollIntoView({ block: 'nearest' });
	};
</script>

<div class={['multi-select', { end: align === 'end' }]}>
	<button
		type="button"
		class="control"
		role="combobox"
		aria-label={label}
		aria-haspopup="listbox"
		aria-expanded={open}
		aria-controls={open ? `${id}-list` : undefined}
		aria-activedescendant={open ? `${id}-${active}` : undefined}
		onclick={() => (open ? (open = false) : show())}
		{onkeydown}
		onblur={() => (open = false)}
	>
		<!-- 이름은 aria-label로 읽히니 값으로는 켜진 수만 읽히게 한다. -->
		<span class="value">
			<span aria-hidden="true">{label}</span>
			<!-- 켜진 항목이 없어도 자리는 잡아 두어 너비가 바뀌지 않게 한다. -->
			<span class={['count', { none: !count }]}>{count}</span>
		</span>
		<span class="caret"><Icon name="caret" /></span>
	</button>
	{#if open}
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions (누르는 동안 버튼이 초점을 잃지 않게 한다) -->
		<ul
			id="{id}-list"
			class="list"
			role="listbox"
			aria-label={label}
			aria-multiselectable="true"
			onmousedown={(event) => event.preventDefault()}
			{@attach revealActive}
		>
			{#each options as option, index (option.value)}
				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_interactive_supports_focus (키보드는 버튼이 받아 aria-activedescendant로 알린다) -->
				<li
					id="{id}-{index}"
					role="option"
					aria-selected={values.includes(option.value)}
					class={{ active: index === active }}
					onclick={() => toggle(index)}
					onpointermove={() => (active = index)}
				>
					<!-- 여러 개를 따로 켤 수 있다는 것이 보이게 항목마다 체크 상자를 앞에 둔다. -->
					<span class="box" aria-hidden="true"><Icon name="check" /></span>
					{option.label}
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.multi-select {
		position: relative;
	}

	button {
		width: 100%;
		justify-content: space-between;
		padding-right: var(--space-2-5);
		font-size: var(--font-size-control);
	}

	.value {
		display: flex;
		gap: var(--space-1);
		white-space: nowrap;
	}

	.count {
		font-weight: var(--font-weight-medium);
		color: var(--color-text-subtle);
	}

	.count.none {
		visibility: hidden;
	}

	.caret {
		display: flex;
		color: var(--color-text-subtle);
	}

	.list {
		position: absolute;
		z-index: 20;
		top: calc(100% + var(--space-1));
		left: 0;
		/* 버튼보다 좁은 곳에 붙어도 줄이지 않고 가장 긴 항목만큼 넓힌다. 가로 스크롤은 두지 않는다. */
		width: max-content;
		min-width: 100%;
		max-height: 320px;
		overflow: hidden auto;
		overscroll-behavior: contain;
		padding: var(--space-1);
		background: var(--color-surface);
		border-radius: var(--radius-lg);
		box-shadow: var(--shadow-popover);
	}

	.end .list {
		left: auto;
		right: 0;
	}

	li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--size-chip);
		padding: 0 var(--space-2-5);
		border-radius: var(--radius-xs);
		font-size: var(--font-size-control);
		font-weight: var(--font-weight-medium);
		color: var(--color-text-secondary);
		white-space: nowrap;
		cursor: pointer;
	}

	li.active {
		background: var(--color-surface-sunken);
		color: var(--color-text);
	}

	/* 굵기는 그대로 둔다. 켜고 끌 때 글자 너비가 달라지면 목록 너비가 흔들린다. */
	li[aria-selected='true'] {
		color: var(--color-text);
	}

	.box {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: var(--size-checkbox);
		height: var(--size-checkbox);
		background: var(--color-surface);
		border-radius: var(--radius-check);
		box-shadow: inset 0 0 0 1.5px var(--color-border-strong);
		/* 꺼져 있을 때는 체크 표시가 상자 색에 묻혀 보이지 않는다. */
		color: var(--color-surface);
	}

	li[aria-selected='true'] .box {
		background: var(--color-accent);
		box-shadow: none;
		color: var(--color-on-accent);
	}

	@media (max-width: 760px) {
		.multi-select {
			flex: 1;
		}

		button,
		li {
			font-size: var(--font-size-input);
		}
	}
</style>
