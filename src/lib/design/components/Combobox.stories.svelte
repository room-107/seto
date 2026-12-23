<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import { expect, fn } from 'storybook/test';
	import Combobox, { type ComboboxOption } from './Combobox.svelte';

	const options: ComboboxOption[] = [
		{ value: '16.5.3' },
		{ value: '15.5.29', note: '권장 버전' },
		{ value: '14.2.35' },
		{ value: '14.2.5' },
		{ value: '16.6.0-canary.28', note: '프리릴리스' }
	];

	const { Story } = preview.meta({
		title: 'Components/Combobox',
		component: Combobox,
		tags: ['autodocs'],
		args: {
			label: '지금 버전',
			options,
			value: '',
			placeholder: '버전 입력',
			emptyLabel: '맞는 버전이 없습니다.',
			moreLabel: '버전을 입력하면 더 찾을 수 있습니다.',
			onchange: fn()
		}
	});
</script>

<script lang="ts">
	let picked = $state('');
</script>

{#snippet template(args: {
	label: string;
	options: ComboboxOption[];
	placeholder?: string;
	emptyLabel: string;
	moreLabel: string;
	onchange: (value: string) => void;
})}
	<div class="frame">
		<Combobox
			{...args}
			value={picked}
			onchange={(value) => {
				picked = value;
				args.onchange(value);
			}}
		/>
	</div>
{/snippet}

<Story
	name="Type to narrow"
	{template}
	play={async ({ canvas, userEvent, args }) => {
		const input = canvas.getByRole('combobox', { name: '지금 버전' });
		await userEvent.type(input, '14.2');
		await expect(canvas.getAllByRole('option')).toHaveLength(2);
		await userEvent.keyboard('{ArrowDown}{Enter}');
		await expect(args.onchange).toHaveBeenLastCalledWith('14.2.5');
		await expect(input).toHaveValue('14.2.5');
		await expect(canvas.queryByRole('listbox')).not.toBeInTheDocument();
	}}
/>

<Story
	name="Pick with pointer"
	{template}
	play={async ({ canvas, userEvent, args }) => {
		await userEvent.click(canvas.getByRole('combobox'));
		await expect(canvas.getAllByRole('option')).toHaveLength(5);
		await userEvent.click(canvas.getByRole('option', { name: /15\.5\.29/ }));
		await expect(args.onchange).toHaveBeenLastCalledWith('15.5.29');
	}}
/>

<Story
	name="Exact match first"
	args={{
		options: ['16.16', '16.10', '16.1', '1.20', '1.2', 'v1.2.0-rc.1', 'v11.2.0', 'v1.2.0'].map(
			(value) => ({ value })
		)
	}}
	{template}
	play={async ({ canvas, userEvent, args }) => {
		const input = canvas.getByRole('combobox');
		const shown = () => canvas.getAllByRole('option').map((option) => option.textContent?.trim());

		await userEvent.type(input, '16.1');
		await expect(shown()).toEqual(['16.1', '16.16', '16.10']);
		await userEvent.keyboard('{Enter}');
		await expect(args.onchange).toHaveBeenLastCalledWith('16.1');

		await userEvent.clear(input);
		await userEvent.type(input, '1.2{Enter}');
		await expect(args.onchange).toHaveBeenLastCalledWith('1.2');

		// 앞의 v는 적어도 되고 빼도 된다.
		await userEvent.clear(input);
		await userEvent.type(input, '1.2.0');
		await expect(shown()).toEqual(['v1.2.0', 'v1.2.0-rc.1', 'v11.2.0']);
		await userEvent.keyboard('{Enter}');
		await expect(args.onchange).toHaveBeenLastCalledWith('v1.2.0');

		await userEvent.clear(input);
		await userEvent.type(input, 'v16.10');
		await userEvent.tab();
		await expect(args.onchange).toHaveBeenLastCalledWith('16.10');
	}}
/>

<Story
	name="No match returns to the picked value"
	{template}
	play={async ({ canvas, userEvent, args }) => {
		const input = canvas.getByRole('combobox');
		await userEvent.type(input, '16.5.3');
		await userEvent.tab();
		await expect(args.onchange).toHaveBeenLastCalledWith('16.5.3');

		await userEvent.clear(input);
		await userEvent.type(input, '99');
		await expect(canvas.getByText('맞는 버전이 없습니다.')).toBeVisible();
		await userEvent.keyboard('{Escape}');
		await expect(input).toHaveValue('16.5.3');
		await expect(args.onchange).toHaveBeenCalledTimes(1);
	}}
/>

<Story
	name="Long list"
	args={{ options: Array.from({ length: 300 }, (_, index) => ({ value: `1.${300 - index}.0` })) }}
	{template}
	play={async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole('combobox'));
		await expect(canvas.getAllByRole('option')).toHaveLength(100);
		await expect(canvas.getByText('버전을 입력하면 더 찾을 수 있습니다.')).toBeVisible();
		await userEvent.keyboard('1.7.0');
		await expect(canvas.getAllByRole('option')).toHaveLength(1);
	}}
/>

<Story
	name="Error"
	args={{ value: '99.9', error: '목록에 없는 버전입니다.' }}
	play={async ({ canvas }) => {
		await expect(canvas.getByRole('combobox')).toHaveAccessibleDescription('목록에 없는 버전입니다.');
	}}
/>

<Story
	name="Disabled"
	args={{ disabled: true }}
	{template}
	play={async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole('combobox'));
		await expect(canvas.queryByRole('listbox')).not.toBeInTheDocument();
	}}
/>

<Story
	name="List wider than the field opens to the left"
	args={{ align: 'end' }}
	play={async ({ canvas, userEvent }) => {
		const input = canvas.getByRole('combobox');
		await userEvent.click(input);
		const list = canvas.getByRole('listbox').parentElement!.getBoundingClientRect();
		const field = input.getBoundingClientRect();
		await expect(list.width).toBeGreaterThan(field.width);
		await expect(Math.abs(list.right - field.right)).toBeLessThan(1);
	}}
>
	{#snippet template(args)}
		<div class="corner"><Combobox {...args} /></div>
	{/snippet}
</Story>

<style>
	.corner {
		width: 140px;
		margin-left: auto;
		min-height: 260px;
	}

	.frame {
		max-width: 280px;
		min-height: 260px;
	}
</style>
