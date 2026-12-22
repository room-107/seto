<!-- 아이콘만 보이는 버튼. 머리 막대처럼 좁은 곳에 놓는다. 배경과 테두리가 없다. -->
<script lang="ts">
	import Icon, { type IconName } from './Icon.svelte';

	type Props = {
		/** 화면에는 보이지 않고 보조 기술이 읽는 이름. */
		label: string;
		icon: IconName;
		onclick: () => void;
	};

	let { label, icon, onclick }: Props = $props();
</script>

<button type="button" aria-label={label} {onclick}><Icon name={icon} /></button>

<style>
	button {
		flex: none;
		display: flex;
		align-items: center;
		justify-content: center;
		width: var(--size-control);
		height: var(--size-control);
		border-radius: var(--radius-md);
		color: var(--color-text-secondary);
		cursor: pointer;
	}

	button:hover {
		color: var(--color-text);
	}
</style>
