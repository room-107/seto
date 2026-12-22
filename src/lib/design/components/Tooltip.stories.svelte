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

<style>
	.frame {
		padding: var(--space-6);
	}
</style>
