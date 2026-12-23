<script lang="ts" module>
	export type SortDirection = 'ascending' | 'descending';
</script>

<script lang="ts">
	import Icon from './Icon.svelte';
	import Tooltip from './Tooltip.svelte';

	type Props = {
		/** 긴 머리글을 넓은 화면에서 두 줄로 놓으려면 그 자리에 줄바꿈 문자를 둔다. */
		label: string;
		/** 이 열로 정렬 중일 때만 준다. */
		direction?: SortDirection;
		/** 정렬할 수 없는 열이면 주지 않는다. */
		onsort?: () => void;
		/** toggle은 내림차순을 켜고 끄기만 한다. */
		mode?: 'cycle' | 'toggle';
		/** 주면 머리글 앞에 정보 아이콘을 두고, 올리거나 초점을 주면 이 설명을 띄운다. */
		hint?: string;
		class?: string;
	};

	let { label, direction, onsort, mode = 'cycle', hint, class: className }: Props = $props();

	const icon = $derived(
		mode === 'toggle'
			? 'chevronDown'
			: direction === 'ascending'
				? 'sortAscending'
				: direction === 'descending'
					? 'sortDescending'
					: 'sort'
	);
</script>

{#snippet info()}
	<button type="button" class="info" aria-label={hint}><Icon name="info" /></button>
{/snippet}

<th class={className} aria-sort={direction}>
	<span class="head">
		{#if hint}<Tooltip text={hint} trigger={info} />{/if}
		{#if onsort}
			<button type="button" class="sort" onclick={onsort}>
				<span class="label">{label}</span><span class={['icon', { active: direction }]}><Icon name={icon} /></span>
			</button>
		{:else}
			{label}
		{/if}
	</span>
</th>

<style>
	.head {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
	}

	.info {
		display: flex;
		color: var(--color-text-faint);
		cursor: help;
	}

	.info:hover,
	.info:focus-visible {
		color: var(--color-text);
	}

	.sort {
		font-weight: var(--font-weight-semibold);
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
	}

	@media (min-width: 761px) {
		.label {
			white-space: pre;
			text-align: left;
		}
	}

	.sort:hover {
		color: var(--color-text);
	}

	.icon {
		display: flex;
		color: var(--color-text-faint);
	}

	.icon.active {
		color: var(--color-text);
	}
</style>
