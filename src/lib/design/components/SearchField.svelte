<script lang="ts">
	import Icon from './Icon.svelte';

	type Props = {
		label: string;
		value: string;
		oninput: (value: string) => void;
		/** 줄에 남는 너비를 차지한다. */
		grow?: boolean;
	};

	let { label, value, oninput, grow = false }: Props = $props();

	const id = $props.id();
</script>

<div class={['search', { grow }]}>
	<span class="icon"><Icon name="search" /></span>
	<label class="sr-only" for={id}>{label}</label>
	<input
		{id}
		type="search"
		placeholder={label}
		{value}
		autocomplete="off"
		oninput={(event) => oninput(event.currentTarget.value)}
	/>
</div>

<style>
	.search {
		flex: 0 1 270px;
		position: relative;
	}

	.grow {
		flex: 1 1 320px;
	}

	.icon {
		display: flex;
		position: absolute;
		left: var(--space-3);
		top: calc((var(--size-control) - 16px) / 2);
		color: var(--color-text-subtle);
		pointer-events: none;
	}

	input {
		width: 100%;
		height: var(--size-control);
		border: 0;
		border-radius: var(--radius-md);
		padding: 0 var(--space-3) 0 36px;
		background: var(--color-surface-sunken);
		box-shadow: var(--shadow-field);
		font-size: var(--font-size-input);
	}

	input::placeholder {
		color: var(--color-text-subtle);
	}

	input:focus {
		outline: 2px solid var(--color-accent);
		outline-offset: 0;
		background: var(--color-surface);
	}

	@media (max-width: 760px) {
		.search {
			flex: 1 1 100%;
		}
	}
</style>
