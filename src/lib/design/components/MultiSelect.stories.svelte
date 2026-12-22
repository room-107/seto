<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import { expect, fn } from 'storybook/test';
	import MultiSelect, { type MultiSelectOption } from './MultiSelect.svelte';

	const options: MultiSelectOption[] = [
		{ value: 'pre', label: '프리릴리스' },
		{ value: 'eol', label: '지원 종료' }
	];

	const { Story } = preview.meta({
		title: 'Components/MultiSelect',
		component: MultiSelect,
		tags: ['autodocs'],
		args: { label: '표시', options, values: ['eol'], onchange: fn() }
	});
</script>

<script lang="ts">
	let shown = $state(['eol']);
</script>

{#snippet stateful(args: {
	label: string;
	options: MultiSelectOption[];
	onchange: (values: string[]) => void;
	align?: 'start' | 'end';
})}
	<div class="row">
		<MultiSelect
			label={args.label}
			options={args.options}
			values={shown}
			align={args.align}
			onchange={(values) => {
				shown = values;
				args.onchange(values);
			}}
		/>
		<span class="muted">켜짐: {shown.join(', ') || '없음'}</span>
	</div>
{/snippet}

<Story
	name="Toggle with pointer"
	play={async ({ canvas, userEvent, args }) => {
		const trigger = canvas.getByRole('combobox', { name: '표시' });
		await expect(trigger).toHaveAttribute('aria-expanded', 'false');
		await expect(trigger).toHaveTextContent('표시 1');
		await userEvent.click(trigger);
		const list = canvas.getByRole('listbox', { name: '표시' });
		await expect(list).toHaveAttribute('aria-multiselectable', 'true');
		await expect(canvas.getByRole('option', { name: '지원 종료' })).toHaveAttribute(
			'aria-selected',
			'true'
		);

		// 켜도 목록은 열려 있고, 값은 항목 순서대로 온다.
		await userEvent.click(canvas.getByRole('option', { name: '프리릴리스' }));
		await expect(args.onchange).toHaveBeenLastCalledWith(['pre', 'eol']);
		await expect(list).toBeVisible();
		await expect(trigger).toHaveTextContent('표시 2');

		await userEvent.click(canvas.getByRole('option', { name: '지원 종료' }));
		await expect(args.onchange).toHaveBeenLastCalledWith(['pre']);
		await expect(canvas.getByRole('option', { name: '지원 종료' })).toHaveAttribute(
			'aria-selected',
			'false'
		);
		await expect(canvas.getByText('켜짐: pre')).toBeVisible();

		await userEvent.click(trigger);
		await expect(canvas.queryByRole('listbox')).not.toBeInTheDocument();
	}}
>
	{#snippet template(args)}{@render stateful(args)}{/snippet}
</Story>

<Story
	name="Toggle with keyboard"
	play={async ({ canvas, userEvent, args }) => {
		const trigger = canvas.getByRole('combobox', { name: '표시' });
		trigger.focus();
		await userEvent.keyboard('{ArrowDown}');
		await expect(canvas.getByRole('listbox')).toBeVisible();
		await expect(canvas.getByRole('option', { name: '프리릴리스' })).toHaveClass(/active/);

		await userEvent.keyboard('{Enter}');
		await expect(args.onchange).toHaveBeenLastCalledWith(['pre', 'eol']);
		await expect(canvas.getByRole('listbox')).toBeVisible();

		await userEvent.keyboard('{ArrowDown}');
		await expect(canvas.getByRole('option', { name: '지원 종료' })).toHaveClass(/active/);
		await userEvent.keyboard(' ');
		await expect(args.onchange).toHaveBeenLastCalledWith(['pre']);
		await userEvent.keyboard('{ArrowUp} ');
		await expect(args.onchange).toHaveBeenLastCalledWith([]);
		// 켜진 항목이 없으면 수를 적지 않는다.
		await expect(canvas.getByText('0')).not.toBeVisible();

		await userEvent.keyboard('{Escape}');
		await expect(canvas.queryByRole('listbox')).not.toBeInTheDocument();
		await expect(trigger).toHaveFocus();

		await userEvent.keyboard('{Enter}');
		await expect(canvas.getByRole('listbox')).toBeVisible();
		await userEvent.tab();
		await expect(canvas.queryByRole('listbox')).not.toBeInTheDocument();
	}}
>
	{#snippet template(args)}{@render stateful(args)}{/snippet}
</Story>

<Story
	name="Open"
	args={{ values: ['pre', 'eol'] }}
	play={async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole('combobox'));
		await expect(canvas.getAllByRole('option', { selected: true })).toHaveLength(2);
	}}
/>

<Story
	name="Aligned to end"
	args={{ align: 'end' }}
	play={async ({ canvas, userEvent }) => {
		const trigger = canvas.getByRole('combobox', { name: '표시' });
		await userEvent.click(trigger);
		const list = canvas.getByRole('listbox');
		await expect(Math.round(list.getBoundingClientRect().right)).toBe(
			Math.round(trigger.getBoundingClientRect().right)
		);
	}}
>
	{#snippet template(args)}
		<div class="end">{@render stateful(args)}</div>
	{/snippet}
</Story>

<style>
	.row {
		display: flex;
		gap: var(--space-3);
		align-items: flex-start;
		min-height: 140px;
	}

	.end {
		display: flex;
		justify-content: flex-end;
	}
</style>
