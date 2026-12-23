<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import { expect, waitFor } from 'storybook/test';
	import Tooltip from './Tooltip.svelte';

	const { Story } = preview.meta({
		title: 'Components/Tooltip',
		component: Tooltip,
		tags: ['autodocs'],
		args: { text: '그 버전에 걸린 취약점 중 가장 높은 CVSS 점수(0~10)' }
	});
</script>

<Story
	name="Text trigger"
	play={async ({ canvas, userEvent, canvasElement }) => {
		const label = canvas.getByText('최고 CVSS');
		const tooltip = canvasElement.ownerDocument.querySelector('[role="tooltip"]');
		await userEvent.hover(label);
		await waitFor(() => expect(tooltip?.matches(':popover-open')).toBe(true));
		await expect(label).toHaveAttribute('aria-describedby', tooltip?.id);
		await userEvent.unhover(label);
		await waitFor(() => expect(tooltip?.matches(':popover-open')).toBe(false));

		label.focus();
		await waitFor(() => expect(tooltip?.matches(':popover-open')).toBe(true));
		await userEvent.keyboard('{Escape}');
		await waitFor(() => expect(tooltip?.matches(':popover-open')).toBe(false));
	}}
>
	{#snippet template(args)}
		<div class="frame"><Tooltip text={args.text}>최고 CVSS</Tooltip></div>
	{/snippet}
</Story>

<Story name="Button trigger">
	{#snippet template(args)}
		<div class="frame">
			<Tooltip text={args.text}>
				{#snippet trigger(describedBy)}
					<button type="button" class="control" aria-describedby={describedBy}>최고 CVSS</button>
				{/snippet}
			</Tooltip>
		</div>
	{/snippet}
</Story>

<Story
	name="Grouped content stays open after a tap"
	play={async ({ canvas, canvasElement }) => {
		const button = canvas.getByRole('button', { name: '지원 파일 전체 보기' });
		const tooltip = canvasElement.ownerDocument.querySelector('[role="tooltip"]');
		const touch = (type: string, target: Element, bubbles = true) =>
			target.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', bubbles }));
		const anchor = button.parentElement!;
		touch('pointerenter', anchor, false);
		touch('pointerleave', anchor, false);
		await expect(tooltip?.matches(':popover-open')).toBe(true);
		await expect(tooltip).toHaveTextContent('docker-compose.yml');
		touch('pointerdown', canvasElement);
		await expect(tooltip?.matches(':popover-open')).toBe(false);
	}}
>
	{#snippet template()}
		<div class="frame">
			<Tooltip>
				{#snippet trigger(describedBy)}
					<button type="button" aria-describedby={describedBy}>지원 파일 전체 보기</button>
				{/snippet}
				{#snippet content()}
					<strong>데이터베이스·서버</strong><br />docker-compose.yml, Dockerfile, .nvmrc
				{/snippet}
			</Tooltip>
		</div>
	{/snippet}
</Story>

<style>
	.frame {
		padding: var(--space-6);
	}
</style>
