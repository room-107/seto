<!--
	표를 불러오는 동안 보여주는 자리. 표와 같은 줄 높이와 여백으로 그려서, 데이터가 와도 화면이 덜 흔들린다.
	화면 읽기 프로그램에는 label만 알린다.
-->
<script lang="ts">
	import Skeleton from './Skeleton.svelte';

	type Props = {
		/** 불러오는 중이라는 안내. 화면에는 보이지 않는다. */
		label: string;
		rows?: number;
		columns?: number;
		/** 표 머리글 자리. 표가 놓일지 아직 모르면 뺀다. */
		head?: boolean;
	};

	let { label, rows = 8, columns = 6, head = true }: Props = $props();

	const WIDTHS = ['72%', '56%', '40%', '64%', '48%', '36%'];
	const rowIds = $derived(Array.from({ length: rows }, (_, index) => `row-${index}`));
	const columnIds = $derived(Array.from({ length: columns }, (_, index) => `column-${index}`));
</script>

<div
	class="skeleton-table"
	role="status"
	aria-label={label}
	aria-busy="true"
	style:--columns={columns - 1}
>
	{#if head}
		<div class="head">
			{#each columnIds as column (column)}<Skeleton width="48%" height="10px" />{/each}
		</div>
	{/if}
	{#each rowIds as row, rowIndex (row)}
		<div class="row">
			{#each columnIds as column, columnIndex (column)}
				<Skeleton width={WIDTHS[(rowIndex + columnIndex) % WIDTHS.length]} />
			{/each}
		</div>
	{/each}
</div>

<style>
	.skeleton-table {
		margin-inline: calc(-1 * var(--gutter));
	}

	.head,
	.row {
		display: grid;
		grid-template-columns: 1.2fr repeat(var(--columns, 5), 1fr);
		gap: var(--space-6);
		align-items: center;
		padding-inline: var(--gutter);
	}

	.head {
		height: 40px;
		background: var(--color-bg);
		border-block: 1px solid var(--color-border);
	}

	.row {
		height: 58px;
		border-bottom: 1px solid var(--color-border);
	}

	.row:last-child {
		border-bottom: 0;
	}
</style>
