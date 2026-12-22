<script lang="ts" module>
	export type SegmentOption<T extends string = string> = {
		value: T;
		label: string;
		count?: number;
		disabled?: boolean;
	};
</script>

<script lang="ts" generics="T extends string">
	type Props = {
		label: string;
		options: SegmentOption<T>[];
		value: T;
		onchange: (value: T) => void;
	};

	let { label, options, value, onchange }: Props = $props();
</script>

<div class="segmented" role="group" aria-label={label}>
	{#each options as option (option.value)}
		<button
			type="button"
			aria-pressed={option.value === value}
			disabled={option.disabled}
			onclick={() => onchange(option.value)}
		>
			{option.label}{#if option.count !== undefined}<span class="count">{option.count}</span>{/if}
		</button>
	{/each}
</div>

<style>
	.segmented {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1-5);
	}

	button {
		height: var(--size-chip);
		padding: 0 var(--space-3-5);
		border-radius: var(--radius-pill);
		background: var(--color-surface);
		box-shadow: inset 0 0 0 1px var(--color-border);
		color: var(--color-text);
		font-weight: var(--font-weight-semibold);
		font-size: var(--font-size-control);
		white-space: nowrap;
	}

	.count {
		font-weight: var(--font-weight-medium);
		color: var(--color-text-subtle);
		margin-left: 5px;
	}

	button:hover {
		background: var(--color-surface-sunken);
	}

	button[aria-pressed='true'] {
		background: var(--color-accent);
		color: var(--color-on-accent);
		box-shadow: none;
	}

	button[aria-pressed='true'] .count {
		color: var(--color-on-accent-muted);
	}

	button:disabled {
		color: var(--color-text-faint);
		background: none;
	}

	button:disabled .count {
		color: inherit;
	}

	@media (max-width: 760px) {
		.segmented {
			flex-wrap: nowrap;
			overflow-x: auto;
			margin-inline: calc(-1 * var(--gutter));
			padding: var(--space-0-5) var(--gutter);
			scrollbar-width: none;
		}

		button {
			flex: none;
		}
	}
</style>
