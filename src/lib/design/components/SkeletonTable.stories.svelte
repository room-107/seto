<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import { expect } from 'storybook/test';
	import Panel from './Panel.svelte';
	import Skeleton from './Skeleton.svelte';
	import SkeletonTable from './SkeletonTable.svelte';

	const { Story } = preview.meta({
		title: 'Components/SkeletonTable',
		component: SkeletonTable,
		tags: ['autodocs'],
		args: { label: '버전 목록을 불러오는 중입니다.', rows: 6, columns: 8 }
	});
</script>

<Story
	name="Loading table"
	play={async ({ canvas }) => {
		await expect(canvas.getByRole('status', { name: '버전 목록을 불러오는 중입니다.' })).toHaveAttribute(
			'aria-busy',
			'true'
		);
	}}
>
	{#snippet template(args)}
		<Panel><SkeletonTable {...args} /></Panel>
	{/snippet}
</Story>

<Story
	name="Without head"
	args={{ head: false }}
	play={async ({ canvas }) => {
		await expect(canvas.getByRole('status').children).toHaveLength(6);
	}}
>
	{#snippet template(args)}
		<Panel><SkeletonTable {...args} /></Panel>
	{/snippet}
</Story>

<Story name="Single bar" asChild>
	<Panel><Skeleton width="40%" height="20px" /></Panel>
</Story>
