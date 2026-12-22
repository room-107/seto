<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import { expect, fn } from 'storybook/test';
	import Button from './Button.svelte';

	const { Story } = preview.meta({
		title: 'Components/Button',
		component: Button,
		tags: ['autodocs'],
		argTypes: {
			variant: { control: 'inline-radio', options: ['outline', 'text'] },
			href: { control: 'text' },
			external: { control: 'boolean' }
		},
		args: { variant: 'outline', onclick: fn() }
	});
</script>

<Story
	name="Outline"
	play={async ({ canvas, userEvent, args }) => {
		await userEvent.click(canvas.getByRole('button', { name: '관련 패키지 보기' }));
		await expect(args.onclick).toHaveBeenCalledOnce();
	}}
>
	관련 패키지 보기
</Story>

<Story name="Text" args={{ variant: 'text' }}>검색과 필터 지우기</Story>

<Story
	name="External link"
	args={{ href: 'https://osv.dev/vulnerability/GHSA-f3mh-rxg3-f5g2', external: true }}
	play={async ({ canvas }) => {
		const link = canvas.getByRole('link', { name: 'OSV' });
		await expect(link).toHaveAttribute('target', '_blank');
		await expect(link).toHaveAttribute('rel', 'noopener');
	}}
>
	OSV
</Story>
