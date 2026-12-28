<!-- 쓰고 있는 버전을 고르는 상자. 표에 수십 개가 놓이고 버전이 수백 개라 브라우저의 선택 상자를 쓴다. -->
<script lang="ts">
	import { Icon } from 'room-107-design-system';
	import { useMessages } from '#lib/i18n/index.ts';

	type Props = {
		/** 스택의 이름. */
		name: string;
		versions: string[];
		/** 고른 버전. 아직 고르지 않았으면 빈 글자다. */
		value: string;
		/** 이미 목록에 있어 고를 수 없는 버전. */
		used: ReadonlySet<string>;
		/** 고르지 않은 상태를 적는 글. 없으면 그 상태로 돌릴 수 없다. */
		initial?: string;
		/** 고른 뒤에 초점을 되돌릴 때 찾는 이름. */
		id: string;
		wide?: boolean;
		onchange: (version: string) => void;
	};

	let { name, versions, value, used, initial, id, wide = false, onchange }: Props = $props();

	const m = useMessages();
</script>

<span class={['picker', { wide }]}>
	<select
		class="control"
		aria-label={m.check.picker.label(name)}
		data-picker={id}
		{value}
		onchange={(event) => onchange(event.currentTarget.value)}
	>
		{#if initial}<option value="">{initial}</option>{/if}
		{#each versions as version (version)}
			<option disabled={used.has(version)}>{version}</option>
		{/each}
	</select>
	<span class="caret"><Icon name="caret" /></span>
</span>

<style>
	.picker {
		position: relative;
		display: block;
		width: 140px;
		max-width: 100%;
	}

	select {
		appearance: none;
		border: 0;
		width: 100%;
		padding-right: var(--space-8);
		text-overflow: ellipsis;
	}

	option {
		background: var(--color-surface);
		color: var(--color-text);
	}

	.caret {
		position: absolute;
		right: var(--space-3);
		top: calc((var(--size-control) - 16px) / 2);
		display: flex;
		color: var(--color-text-subtle);
		pointer-events: none;
	}

	@media (max-width: 760px) {
		.picker {
			width: 100px;
		}

		.wide {
			width: 126px;
		}

		/* 긴 버전(1.4.5-lts.1)이 잘리지 않을 만큼만 넓힌다. */
		@supports (field-sizing: content) {
			.picker:not(.wide) {
				width: fit-content;
				min-width: 100px;
				max-width: 126px;
			}

			select {
				field-sizing: content;
			}
		}

		select {
			font-size: var(--font-size-input);
			padding-left: var(--space-3);
			padding-right: var(--space-6);
		}

		.caret {
			right: var(--space-1);
		}
	}
</style>
