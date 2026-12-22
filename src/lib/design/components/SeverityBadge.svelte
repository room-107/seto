<script lang="ts">
	import { useMessages } from '#lib/i18n/index.ts';
	import type { SeverityLevel } from '#lib/severity.ts';

	type Props = { level: SeverityLevel };

	let { level }: Props = $props();

	const m = useMessages();
</script>

{#if level === 'none'}
	<span class="muted">{m.common.noKnown}</span>
{:else}
	<span class={['badge', level]}>{m.severity[level]}</span>
{/if}

<style>
	.badge {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1-5);
		height: 26px;
		padding: 0 9px;
		border-radius: var(--radius-xs);
		background: var(--color-surface);
		box-shadow: var(--shadow-control);
		font-size: var(--font-size-sm);
		font-weight: var(--font-weight-semibold);
		color: var(--color-text-secondary);
	}

	.badge::before {
		content: '';
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: var(--dot);
	}

	.critical {
		--dot: var(--color-severity-critical);
		background: var(--color-critical-surface);
		color: var(--color-critical-text);
		box-shadow: inset 0 0 0 1px var(--color-critical-border);
	}

	.high {
		--dot: var(--color-severity-high);
	}

	.moderate {
		--dot: var(--color-severity-moderate);
	}

	.low {
		--dot: var(--color-severity-low);
	}

	.unknown {
		--dot: var(--color-severity-unknown);
	}
</style>
