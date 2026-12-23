<!--
	선택 상자. 버튼을 누르면 목록이 열린다.
	초점은 버튼에 두고 화살표로 목록을 오간다(WAI-ARIA의 select-only combobox).
-->
<script lang="ts" module>
	export type SelectOption<T extends string = string> = {
		value: T;
		label: string;
		/** 이름 앞에 둘 작은 그림의 주소(국기 등). 글자로 이름이 있으니 대체 글은 두지 않는다. */
		image?: string;
	};

	/** 이 시간 안에 이어 친 글자는 한 낱말로 보고 찾는다. */
	const TYPEAHEAD_MS = 500;
</script>

<script lang="ts" generics="T extends string">
	import type { Attachment } from 'svelte/attachments';
	import Icon, { type IconName } from './Icon.svelte';

	type Props = {
		label: string;
		options: SelectOption<T>[];
		value: T;
		onchange: (value: T) => void;
		/** 주면 고른 값 대신 아이콘만 보이는 작은 버튼이 된다. 목록은 오른쪽 끝에 맞춰 연다. */
		icon?: IconName;
	};

	let { label, options, value, onchange, icon }: Props = $props();

	const id = $props.id();

	let open = $state(false);
	let active = $state(0);
	let typed = { text: '', at: 0 };

	const selectedIndex = $derived(
		Math.max(
			0,
			options.findIndex((option) => option.value === value)
		)
	);

	function show() {
		active = selectedIndex;
		open = true;
	}

	function choose(index: number) {
		open = false;
		const option = options[index];
		if (option && option.value !== value) onchange(option.value);
	}

	/** 친 글자로 시작하는 항목으로 옮긴다. 한 글자를 거듭 치면 다음 항목으로 넘어간다. */
	function typeahead(key: string) {
		const now = Date.now();
		typed = { text: now - typed.at < TYPEAHEAD_MS ? typed.text + key : key, at: now };
		const needle = typed.text.toLowerCase();
		const from = needle.length === 1 ? active + 1 : active;
		const order = options.map((_, index) => (from + index) % options.length);
		const found = order.find((index) => options[index].label.toLowerCase().startsWith(needle));
		if (found !== undefined) active = found;
	}

	const MOVES: Record<string, (current: number, last: number) => number> = {
		ArrowDown: (current, last) => Math.min(current + 1, last),
		ArrowUp: (current) => Math.max(current - 1, 0),
		Home: () => 0,
		End: (_, last) => last
	};

	function onkeydown(event: KeyboardEvent) {
		const { key } = event;
		const printable = key.length === 1 && key !== ' ' && !event.ctrlKey && !event.metaKey;
		if (!open) {
			if (key in MOVES || key === 'Enter' || key === ' ' || printable) {
				event.preventDefault();
				show();
				if (printable) typeahead(key);
			}
			return;
		}
		if (key in MOVES) {
			event.preventDefault();
			active = MOVES[key](active, options.length - 1);
		} else if (key === 'Enter' || key === ' ') {
			event.preventDefault();
			choose(active);
		} else if (key === 'Escape') {
			// 모달 안에서 쓸 때 목록만 닫고 모달은 두도록 여기서 멈춘다.
			event.preventDefault();
			event.stopPropagation();
			open = false;
		} else if (printable) {
			event.preventDefault();
			typeahead(key);
		}
	}

	const revealActive: Attachment<HTMLElement> = (list) => {
		list.children[active]?.scrollIntoView({ block: 'nearest' });
	};
</script>

{#snippet optionLabel(option: SelectOption)}
	{#if option.image}<img class="image" src={option.image} alt="" width="20" height="15" />{/if}<span
		class="text"
		data-text={option.label}>{option.label}</span
	>
{/snippet}

<div class={['select', { 'icon-only': icon }]}>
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
		{#if icon}
			<Icon name={icon} />
		{:else}
			<!-- 가장 긴 항목만큼 자리를 잡아 두어 고를 때 너비가 바뀌지 않게 한다. -->
			<span class="value">
				{#each options as option, index (option.value)}
					<span class={{ current: index === selectedIndex }}>{@render optionLabel(option)}</span>
				{/each}
			</span>
			<span class="caret"><Icon name="caret" /></span>
		{/if}
	</button>
	{#if open}
		<!-- svelte-ignore a11y_no_noninteractive_element_interactions (누르는 동안 버튼이 초점을 잃지 않게 한다) -->
		<ul
			id="{id}-list"
			class="list"
			role="listbox"
			aria-label={label}
			onmousedown={(event) => event.preventDefault()}
			{@attach revealActive}
		>
			{#each options as option, index (option.value)}
				<!-- svelte-ignore a11y_click_events_have_key_events, a11y_interactive_supports_focus (키보드는 버튼이 받아 aria-activedescendant로 알린다) -->
				<li
					id="{id}-{index}"
					role="option"
					aria-selected={index === selectedIndex}
					class={{ active: index === active }}
					onclick={() => choose(index)}
					onpointermove={() => (active = index)}
				>
					<span class="label">{@render optionLabel(option)}</span>
					<span class="check"><Icon name="check" /></span>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.select {
		position: relative;
	}

	button {
		width: 100%;
		justify-content: space-between;
		padding-right: var(--space-2-5);
		font-size: var(--font-size-control);
	}

	.value {
		display: grid;
		text-align: left;
		white-space: nowrap;
	}

	.value > span {
		grid-area: 1 / 1;
		visibility: hidden;
	}

	.value .current {
		visibility: visible;
	}

	.caret {
		display: flex;
		color: var(--color-text-subtle);
	}

	/* 머리 막대 같은 곳에 놓는 아이콘 버튼이라 배경과 테두리 없이 아이콘만 보인다. */
	.icon-only button {
		width: var(--size-control);
		padding: 0;
		justify-content: center;
		background: none;
		box-shadow: none;
	}

	.icon-only button:hover,
	.icon-only button[aria-expanded='true'] {
		background: none;
		color: var(--color-text);
	}

	.label {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	/* 고른 항목은 굵어지고 체크가 붙는다. 어느 것을 골라도 목록 너비가 같도록 모든 줄에 그 자리를 잡아 둔다. */
	li .text {
		display: grid;
	}

	li .text::after {
		content: attr(data-text) / '';
		height: 0;
		overflow: hidden;
		visibility: hidden;
		font-weight: var(--font-weight-semibold);
	}

	.check {
		display: flex;
		visibility: hidden;
	}

	li[aria-selected='true'] .check {
		visibility: visible;
	}

	.image {
		flex: none;
		border-radius: var(--radius-2xs);
		box-shadow: 0 0 0 1px var(--color-border);
	}

	.icon-only .list {
		left: auto;
		right: 0;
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

	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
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

	li[aria-selected='true'] {
		font-weight: var(--font-weight-semibold);
		color: var(--color-text);
	}

	@media (max-width: 760px) {
		.select {
			flex: 1;
		}

		button,
		li {
			font-size: var(--font-size-input);
		}
	}
</style>
