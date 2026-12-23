<!--
	표를 감싸는 스크롤 영역. 머리글과 첫 열을 고정한다.
	안에는 thead, tbody를 그대로 넣고 칸에 아래 클래스를 붙인다.
	- key: 고정되는 첫 열
	- num: 오른쪽 정렬 숫자 칸
	- clickable(tr): 눌러서 여는 행. 행 안의 버튼에는 row-action, 화살표 칸에는 chevron
	- hit(tr): 검색어와 일치해 강조하는 행
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { useMessages } from '#lib/i18n/index.ts';

	type Props = {
		label: string;
		/** dialog는 스스로 스크롤하지 않는다. 모달의 Content가 스크롤하고 머리글이 거기에 붙는다. */
		variant?: 'panel' | 'dialog';
		/** 넓은 화면에서 표를 판의 너비에 맞춘다. 모자라면 첫 열의 글이 줄을 바꾼다. */
		fit?: boolean;
		/** 넓은 화면에서 열 너비를 칸의 내용이 아니라 th에 적은 너비로 정한다. 줄이 늘거나 바뀌어도 열이 움직이지 않는다. */
		fixed?: boolean;
		children: Snippet;
	};

	let { label, variant = 'panel', fit = false, fixed = false, children }: Props = $props();

	const m = useMessages();

	let scrolled = $state(false);
</script>

{#if variant === 'dialog'}
	<div class="table-scroll dialog">
		<table aria-label={label}>{@render children()}</table>
	</div>
{:else}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex (키보드로 좌우 스크롤하려면 초점을 받아야 한다) -->
	<div
		class={['table-scroll', 'panel', { scrolled, fit: fit || fixed, fixed }]}
		tabindex="0"
		role="region"
		aria-label={m.common.scrollable(label)}
		onscroll={(event) => (scrolled = event.currentTarget.scrollLeft > 2)}
	>
		<table>{@render children()}</table>
	</div>
{/if}

<style>
	.panel {
		overflow: auto;
		max-height: min(780px, calc(100dvh - 80px));
		overscroll-behavior-x: contain;
		margin-inline: calc(-1 * var(--gutter));
	}

	table {
		border-collapse: separate;
		border-spacing: 0;
		min-width: 100%;
		width: max-content;
	}

	.table-scroll :global(th) {
		position: sticky;
		top: 0;
		z-index: 2;
		background: var(--color-bg);
		color: var(--color-text-muted);
		font-size: var(--font-size-sm);
		font-weight: var(--font-weight-semibold);
		text-align: left;
		white-space: nowrap;
		padding: var(--space-2-5) var(--space-3-5);
		border-block: 1px solid var(--color-border);
	}

	.table-scroll :global(td) {
		padding: 0 var(--space-3-5);
		height: 58px;
		white-space: nowrap;
		border-bottom: 1px solid var(--color-border);
		background: var(--color-surface);
		color: var(--color-text-secondary);
	}

	.table-scroll :global(tr:last-child td) {
		border-bottom: 0;
	}

	.table-scroll :global(tbody tr:hover td) {
		background: var(--color-surface-hover);
	}

	.table-scroll :global(.key) {
		position: sticky;
		left: 0;
		z-index: 1;
		padding-left: var(--gutter);
		color: var(--color-text);
		font-weight: var(--font-weight-bold);
	}

	.table-scroll :global(th.key) {
		z-index: 3;
		color: var(--color-text-muted);
		font-weight: var(--font-weight-semibold);
	}

	.table-scroll :global(.key a) {
		text-decoration: none;
	}

	.table-scroll :global(.key a:hover) {
		text-decoration: underline;
	}

	.scrolled :global(.key) {
		box-shadow: var(--shadow-sticky);
	}

	.table-scroll :global(:is(td, th):last-child) {
		padding-right: var(--space-6);
	}

	.table-scroll :global(.num) {
		text-align: right;
	}

	.table-scroll :global(tr.clickable) {
		cursor: pointer;
	}

	.table-scroll :global(.row-action) {
		font-weight: var(--font-weight-bold);
		color: var(--color-text);
		text-align: left;
	}

	.table-scroll :global(tr.clickable:hover .row-action),
	.table-scroll :global(.row-action:focus-visible) {
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.table-scroll :global(.chevron) {
		color: var(--color-text-faint);
		width: 1%;
	}

	.table-scroll :global(tr.clickable:hover .chevron) {
		color: var(--color-text);
	}

	.dialog table {
		width: 100%;
		table-layout: fixed;
	}

	.dialog :global(td) {
		white-space: normal;
		height: auto;
		padding-block: 11px;
	}

	.dialog :global(:is(td, th):first-child) {
		padding-left: var(--gutter);
	}

	.dialog :global(:is(td, th):last-child) {
		padding-right: var(--gutter);
	}

	.dialog :global(tr.hit td) {
		background: var(--color-highlight);
	}

	.fixed :global(td) {
		padding-block: var(--space-2);
	}

	@media (min-width: 761px) {
		.fit table {
			width: 100%;
		}

		.fit :global(:is(td, th):not(.key)) {
			padding-left: var(--space-3);
		}

		.fit :global(:is(td, th):not(:last-child)) {
			padding-right: var(--space-3);
		}

		.fit :global(.key) {
			white-space: normal;
		}

		/* 이보다 좁으면 열이 눌려 읽기 어렵다. 1280px 화면에서 스크롤 막대를 뺀 너비다. */
		.fixed table {
			table-layout: fixed;
			min-width: 1200px;
		}

		.fixed :global(:is(td, th)) {
			white-space: normal;
		}

		.fixed :global(td) {
			overflow-wrap: anywhere;
		}
	}

	@media (max-width: 760px) {
		.table-scroll :global(:is(td, th)) {
			padding-inline: 11px;
		}

		.table-scroll :global(.key) {
			max-width: 178px;
			white-space: normal;
		}

		.dialog :global(td.num) {
			font-size: var(--font-size-md);
		}
	}
</style>
