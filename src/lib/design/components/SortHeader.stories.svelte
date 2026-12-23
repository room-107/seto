<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import { expect, fn, waitFor } from 'storybook/test';
	import SortHeader from './SortHeader.svelte';

	const { Story } = preview.meta({
		title: 'Components/SortHeader',
		component: SortHeader,
		tags: ['autodocs'],
		args: { label: '최고 CVSS', onsort: fn() }
	});
</script>

<Story
	name="Plain"
	play={async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole('button', { name: '최고 CVSS' }));
		await expect(args.onsort).toHaveBeenCalledOnce();
	}}
>
	{#snippet template(args)}
		<table><thead><tr><SortHeader {...args} /></tr></thead></table>
	{/snippet}
</Story>

<Story
	name="Hint without sort"
	args={{ label: '권장 버전', hint: '가장 새로운 정식 버전', onsort: undefined }}
	play={async ({ args, canvas }) => {
		await expect(canvas.getByRole('columnheader')).toHaveTextContent('권장 버전');
		await expect(canvas.getAllByRole('button')).toEqual([
			canvas.getByRole('button', { name: args.hint })
		]);
	}}
>
	{#snippet template(args)}
		<table><thead><tr><SortHeader {...args} /></tr></thead></table>
	{/snippet}
</Story>

<Story
	name="With hint"
	args={{ hint: '심각도 점수(0~10)', direction: 'descending' }}
	play={async ({ args, canvas, userEvent, canvasElement }) => {
		const info = canvas.getByRole('button', { name: args.hint });
		const tooltip = canvasElement.ownerDocument.querySelector('[role="tooltip"]');
		await userEvent.hover(info);
		await waitFor(() => expect(tooltip?.matches(':popover-open')).toBe(true));
		await userEvent.unhover(info);
		await waitFor(() => expect(tooltip?.matches(':popover-open')).toBe(false));
		await userEvent.click(canvas.getByRole('button', { name: '최고 CVSS' }));
		await expect(args.onsort).toHaveBeenCalledOnce();
	}}
>
	{#snippet template(args)}
		<table><thead><tr><SortHeader {...args} /></tr></thead></table>
	{/snippet}
</Story>

<!-- 넓은 화면에서만 두 줄이 된다. -->
<Story
	name="Two lines"
	args={{ label: 'Latest vulnerability\npublished', direction: 'ascending' }}
	play={async ({ args, canvas, userEvent }) => {
		await expect(canvas.getByRole('columnheader')).toHaveAttribute('aria-sort', 'ascending');
		await userEvent.click(canvas.getByRole('button', { name: /Latest vulnerability\s+published/ }));
		await expect(args.onsort).toHaveBeenCalledOnce();
	}}
>
	{#snippet template(args)}
		<table><thead><tr><SortHeader {...args} /></tr></thead></table>
	{/snippet}
</Story>
