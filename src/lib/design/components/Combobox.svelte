<!--
	글자를 쳐서 좁히는 선택 상자. 항목이 수백 개라 Select로 훑기 어려울 때 쓴다.
	초점은 입력란에 두고 화살표로 목록을 오간다(WAI-ARIA의 editable combobox with list autocomplete).
	목록에 있는 값만 고를 수 있다. 고르지 않고 벗어나면 앞서 고른 값으로 돌아간다.
-->
<script lang="ts" module>
	export type ComboboxOption = {
		/** 화면에 보이는 글자이자 고른 값. */
		value: string;
		/** 이름 뒤에 흐리게 적는 짧은 설명. */
		note?: string;
	};

	/** 한 번에 그리는 항목 수. 나머지는 글자를 쳐서 찾는다. */
	const MAX_SHOWN = 100;
</script>

<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import Icon from './Icon.svelte';

	type Props = {
		label: string;
		options: ComboboxOption[];
		value: string;
		onchange: (value: string) => void;
		placeholder?: string;
		/** 맞는 항목이 없을 때 목록 자리에 적는 말. */
		emptyLabel: string;
		/** 항목이 많아 일부만 보여줄 때 목록 끝에 적는 말. */
		moreLabel: string;
		/** 값이 잘못됐을 때 입력란 아래에 적는 말. */
		error?: string;
		disabled?: boolean;
		/** 목록이 입력란보다 넓을 때 맞추는 쪽. 오른쪽 끝에 놓인 좁은 입력란은 end로 둔다. */
		align?: 'start' | 'end';
		/** 모달이 열릴 때 초점을 받는다. */
		autofocus?: boolean;
	};

	let {
		label,
		options,
		value,
		onchange,
		placeholder,
		emptyLabel,
		moreLabel,
		error,
		disabled = false,
		align = 'start',
		autofocus = false
	}: Props = $props();

	const id = $props.id();

	let open = $state(false);
	let active = $state(0);
	/** 치고 있는 글자. 치기 전에는 없고, 그동안 입력란에는 고른 값이 보인다. */
	let typed = $state<string>();

	/** 견줄 때 쓰는 글자. 버전 앞의 v는 적은 쪽과 적지 않은 쪽을 같게 본다. */
	const keyOf = (text: string) => text.trim().toLowerCase().replace(/^v(?=\d|$)/, '');

	/** 전부 친 값이 맨 앞에 와서 Enter로 골라진다. 16.1을 치면 16.16보다 16.1이 먼저다. */
	const matches = $derived.by(() => {
		const needle = keyOf(typed ?? '');
		if (!needle) return options;
		const at = options.map((option) => ({ option, key: keyOf(option.value) }));
		return [
			...at.filter(({ key }) => key === needle),
			...at.filter(({ key }) => key !== needle && key.startsWith(needle)),
			...at.filter(({ key }) => key.indexOf(needle) > 0)
		].map(({ option }) => option);
	});
	const shown = $derived(matches.slice(0, MAX_SHOWN));

	function show() {
		if (open) return;
		active = Math.max(
			0,
			shown.findIndex((option) => option.value === value)
		);
		open = true;
	}

	function close() {
		open = false;
		typed = undefined;
	}

	function choose(option: ComboboxOption | undefined) {
		if (!option) return;
		close();
		if (option.value !== value) onchange(option.value);
	}

	/** 전부 친 값은 목록에서 고르지 않고 벗어나도 받는다. */
	function leave() {
		if (!typed) return close();
		const needle = keyOf(typed);
		const [first] = matches;
		if (needle && first && keyOf(first.value) === needle) choose(first);
		else close();
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.isComposing) return;
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			if (!open) show();
			else if (event.key === 'ArrowDown') active = Math.min(active + 1, shown.length - 1);
			else active = Math.max(active - 1, 0);
		} else if (event.key === 'Enter' && open) {
			event.preventDefault();
			choose(shown[active]);
		} else if (event.key === 'Escape' && open) {
			event.preventDefault();
			event.stopPropagation();
			close();
		}
	}

	let input: HTMLInputElement | undefined;
	const bindInput: Attachment<HTMLInputElement> = (element) => {
		input = element;
	};

	export function focus() {
		input?.focus();
	}

	/** 초점을 옮기고 목록을 연다. 앞 칸을 고르면 다음 칸으로 이어지는 폼에서 쓴다. */
	export function openList() {
		input?.focus();
		show();
	}

	const revealActive: Attachment<HTMLElement> = (list) => {
		list.children[active]?.scrollIntoView({ block: 'nearest' });
	};
</script>

<div class="combobox">
	<label for={id}>{label}</label>
	<div class="field">
		<!-- svelte-ignore a11y_autofocus (모달이 열릴 때만 쓴다) -->
		<input
			{id}
			{@attach bindInput}
			{disabled}
			{autofocus}
			type="text"
			role="combobox"
			autocomplete="off"
			autocapitalize="off"
			spellcheck="false"
			{placeholder}
			value={typed ?? value}
			aria-autocomplete="list"
			aria-expanded={open}
			aria-controls={open ? `${id}-list` : undefined}
			aria-activedescendant={open && shown.length ? `${id}-${active}` : undefined}
			aria-invalid={error ? 'true' : undefined}
			aria-describedby={error ? `${id}-error` : undefined}
			onclick={show}
			onfocus={(event) => event.currentTarget.select()}
			oninput={(event) => {
				typed = event.currentTarget.value;
				active = 0;
				open = true;
			}}
			{onkeydown}
			onblur={leave}
		/>
		<span class="caret"><Icon name="caret" /></span>
		{#if open}
			<div class={['popover', align]}>
				{#if shown.length}
					<!-- svelte-ignore a11y_no_noninteractive_element_interactions (누르는 동안 입력란이 초점을 잃지 않게 한다) -->
					<ul
						id="{id}-list"
						role="listbox"
						aria-label={label}
						onmousedown={(event) => event.preventDefault()}
						{@attach revealActive}
					>
						{#each shown as option, index (option.value)}
							<!-- svelte-ignore a11y_click_events_have_key_events, a11y_interactive_supports_focus (키보드는 입력란이 받아 aria-activedescendant로 알린다) -->
							<li
								id="{id}-{index}"
								role="option"
								aria-selected={option.value === value}
								class={{ active: index === active }}
								onclick={() => choose(option)}
								onpointermove={() => (active = index)}
							>
								<span class="text" data-text={option.value}>{option.value}</span>
								{#if option.note}<span class="note">{option.note}</span>{/if}
							</li>
						{/each}
					</ul>
				{/if}
				{#if !shown.length || matches.length > shown.length}
					<p role="status">{shown.length ? moreLabel : emptyLabel}</p>
				{/if}
			</div>
		{/if}
	</div>
	{#if error}<p class="error" id="{id}-error">{error}</p>{/if}
</div>

<style>
	label {
		display: block;
		margin-bottom: var(--space-1);
		font-size: var(--font-size-sm);
		font-weight: var(--font-weight-semibold);
		color: var(--color-text-muted);
	}

	.field {
		position: relative;
	}

	input {
		width: 100%;
		height: var(--size-control);
		border: 0;
		border-radius: var(--radius-md);
		padding: 0 36px 0 var(--space-3);
		background: var(--color-surface);
		box-shadow: var(--shadow-control);
		font-size: var(--font-size-input);
		font-weight: var(--font-weight-semibold);
		color: var(--color-text);
	}

	input::placeholder {
		font-weight: var(--font-weight-medium);
		color: var(--color-text-subtle);
	}

	input:focus {
		outline: 2px solid var(--color-accent);
		outline-offset: 0;
	}

	input[aria-invalid] {
		box-shadow: inset 0 0 0 1px var(--color-severity-critical);
	}

	input:disabled {
		background: var(--color-surface-sunken);
		cursor: not-allowed;
	}

	.caret {
		position: absolute;
		right: var(--space-2-5);
		top: calc((var(--size-control) - 16px) / 2);
		color: var(--color-text-subtle);
		pointer-events: none;
	}

	.popover {
		position: absolute;
		z-index: 20;
		top: calc(100% + var(--space-1));
		left: 0;
		width: max-content;
		min-width: 100%;
		max-width: calc(100vw - 2 * var(--page-gutter));
		padding: var(--space-1);
		background: var(--color-surface);
		border-radius: var(--radius-lg);
		box-shadow: var(--shadow-popover);
	}

	.end {
		left: auto;
		right: 0;
	}

	ul {
		max-height: min(320px, 40dvh);
		overflow: hidden auto;
		overscroll-behavior: contain;
	}

	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-4);
		min-height: var(--size-chip);
		padding: 0 var(--space-2-5);
		border-radius: var(--radius-xs);
		font-size: var(--font-size-input);
		color: var(--color-text-secondary);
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

	/* 고른 항목은 굵어진다. 어느 것을 골라도 목록 너비가 같도록 굵은 글자의 자리를 잡아 둔다. */
	.text {
		display: grid;
	}

	.text::after {
		content: attr(data-text) / '';
		height: 0;
		overflow: hidden;
		visibility: hidden;
		font-weight: var(--font-weight-semibold);
	}

	.note {
		font-size: var(--font-size-sm);
		font-weight: var(--font-weight-medium);
		color: var(--color-text-muted);
	}

	.popover p {
		padding: var(--space-2) var(--space-2-5);
		font-size: var(--font-size-sm);
		color: var(--color-text-muted);
	}

	.error {
		margin-top: var(--space-1-5);
		font-size: var(--font-size-sm);
		color: var(--color-critical-text);
	}
</style>
