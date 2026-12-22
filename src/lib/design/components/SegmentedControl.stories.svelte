<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import { expect, fn } from 'storybook/test';
	import SegmentedControl, { type SegmentOption } from './SegmentedControl.svelte';

	const options: SegmentOption[] = [
		{ value: '', label: '전체', count: 11 },
		{ value: 'critical', label: 'Critical', count: 7 },
		{ value: 'high', label: 'High', count: 0, disabled: true },
		{ value: 'moderate', label: 'Moderate', count: 2 },
		{ value: 'low', label: 'Low', count: 0, disabled: true },
		{ value: 'unknown', label: '미분류', count: 0, disabled: true },
		{ value: 'none', label: '없음', count: 2 }
	];

	const { Story } = preview.meta({
		title: 'Components/SegmentedControl',
		component: SegmentedControl,
		tags: ['autodocs'],
		args: { label: '최고 심각도', options, value: '', onchange: fn() }
	});
</script>

<script lang="ts">
	let selected = $state('');
</script>

<Story
	name="Severity filter"
	play={async ({ canvas, userEvent, args }) => {
		const moderate = canvas.getByRole('button', { name: /Moderate/ });
		await userEvent.click(moderate);
		await expect(args.onchange).toHaveBeenCalledWith('moderate');
		await expect(moderate).toHaveAttribute('aria-pressed', 'true');
		await expect(canvas.getByRole('button', { name: /전체/ })).toHaveAttribute(
			'aria-pressed',
			'false'
		);
		await expect(canvas.getByRole('button', { name: /High/ })).toBeDisabled();
	}}
>
	{#snippet template(args)}
		<SegmentedControl
			label={args.label}
			options={args.options}
			value={selected}
			onchange={(value) => {
				selected = value;
				args.onchange(value);
			}}
		/>
	{/snippet}
</Story>
