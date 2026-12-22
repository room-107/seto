<script module lang="ts">
	import emptySearch from '#lib/assets/empty-search.png';
	import preview from '#storybook/preview.ts';
	import Button from './Button.svelte';
	import EmptyState from './EmptyState.svelte';

	const { Story } = preview.meta({
		title: 'Components/EmptyState',
		component: EmptyState,
		tags: ['autodocs'],
		args: { message: '조건에 맞는 버전이 없습니다.' }
	});
</script>

<Story name="Message only" />

<Story name="With action">
	<Button variant="text">검색과 필터 지우기</Button>
</Story>

<Story name="With image" args={{ image: emptySearch }}>
	<Button variant="text">검색과 필터 지우기</Button>
</Story>
