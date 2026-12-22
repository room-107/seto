<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import { expect, fn } from 'storybook/test';
	import IconButton from './IconButton.svelte';

	const { Story } = preview.meta({
		title: 'Components/IconButton',
		component: IconButton,
		tags: ['autodocs'],
		args: { label: '안내', icon: 'megaphone', onclick: fn() }
	});
</script>

<Story
	name="Default"
	play={async ({ args, canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole('button', { name: '안내' }));
		await expect(args.onclick).toHaveBeenCalledOnce();
	}}
/>
