<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import { expect, fn } from 'storybook/test';
	import { FLAGS } from '../flags.ts';
	import type { IconName } from './Icon.svelte';
	import Select, { type SelectOption } from './Select.svelte';

	const options: SelectOption[] = [
		{ value: '', label: '모든 메이저' },
		{ value: '16', label: '16.x' },
		{ value: '15', label: '15.x' },
		{ value: '14', label: '14.x' }
	];

	const { Story } = preview.meta({
		title: 'Components/Select',
		component: Select,
		tags: ['autodocs'],
		args: { label: '메이저 버전', options, value: '', onchange: fn() }
	});
</script>

<script lang="ts">
	let major = $state('');
	let theme = $state('system');
</script>

{#snippet picker(args: { label: string; options: SelectOption[]; icon?: IconName })}
	<div class="row end">
		<Select {...args} value={theme} onchange={(value) => (theme = value)} />
	</div>
{/snippet}

{#snippet stateful(args: { label: string; options: SelectOption[]; onchange: (value: string) => void })}
	<div class="row">
		<Select
			label={args.label}
			options={args.options}
			value={major}
			onchange={(value) => {
				major = value;
				args.onchange(value);
			}}
		/>
		<span class="muted">선택: {major || '전체'}</span>
	</div>
{/snippet}

<Story
	name="Pick with pointer"
	play={async ({ canvas, userEvent, args }) => {
		const trigger = canvas.getByRole('combobox', { name: '메이저 버전' });
		await expect(trigger).toHaveAttribute('aria-expanded', 'false');
		await userEvent.click(trigger);
		await expect(canvas.getByRole('listbox', { name: '메이저 버전' })).toBeVisible();
		await userEvent.click(canvas.getByRole('option', { name: '15.x' }));
		await expect(args.onchange).toHaveBeenCalledWith('15');
		await expect(canvas.queryByRole('listbox')).not.toBeInTheDocument();
		await expect(canvas.getByText('선택: 15')).toBeVisible();
	}}
>
	{#snippet template(args)}{@render stateful(args)}{/snippet}
</Story>

<Story
	name="Pick with keyboard"
	play={async ({ canvas, userEvent, args }) => {
		const trigger = canvas.getByRole('combobox', { name: '메이저 버전' });
		trigger.focus();
		await userEvent.keyboard('{ArrowDown}');
		await expect(canvas.getByRole('listbox')).toBeVisible();
		await userEvent.keyboard('{End}');
		await expect(canvas.getByRole('option', { name: '14.x' })).toHaveClass(/active/);
		await userEvent.keyboard('{ArrowUp}{Enter}');
		await expect(args.onchange).toHaveBeenLastCalledWith('15');
		await expect(trigger).toHaveFocus();

		await userEvent.keyboard('{Enter}');
		await expect(canvas.getByRole('option', { name: '15.x' })).toHaveAttribute(
			'aria-selected',
			'true'
		);
		await userEvent.keyboard('{Escape}');
		await expect(canvas.queryByRole('listbox')).not.toBeInTheDocument();

		await userEvent.keyboard('16');
		await expect(canvas.getByRole('option', { name: '16.x' })).toHaveClass(/active/);
		await userEvent.tab();
		await expect(canvas.queryByRole('listbox')).not.toBeInTheDocument();
	}}
>
	{#snippet template(args)}{@render stateful(args)}{/snippet}
</Story>

<Story
	name="Open"
	args={{ value: '15' }}
	play={async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole('combobox'));
		await expect(canvas.getByRole('option', { name: '15.x' })).toHaveAttribute(
			'aria-selected',
			'true'
		);
	}}
/>

<Story
	name="Icon trigger"
	args={{
		label: '화면 언어',
		icon: 'globe',
		value: 'ko',
		options: [
			{ value: 'ko', label: '한국어', image: FLAGS.kr },
			{ value: 'en', label: 'English', image: FLAGS.us },
			{ value: 'ja', label: '日本語', image: FLAGS.jp }
		]
	}}
	play={async ({ canvas, userEvent }) => {
		const trigger = canvas.getByRole('combobox', { name: '화면 언어' });
		await expect(trigger).not.toHaveTextContent('한국어');
		await userEvent.click(trigger);
		await expect(canvas.getByRole('option', { name: '한국어' })).toHaveAttribute(
			'aria-selected',
			'true'
		);
	}}
/>

<!-- 어느 항목을 골랐든 목록 너비가 같다. 가장 긴 항목을 고르면 넓어지던 문제가 있었다. -->
<Story
	name="Same width for every selection"
	args={{
		label: '화면 테마',
		icon: 'moon',
		options: [
			{ value: 'system', label: '시스템 설정' },
			{ value: 'light', label: '라이트' },
			{ value: 'dark', label: '다크' }
		]
	}}
	play={async ({ canvas, userEvent, args }) => {
		const widths: number[] = [];
		for (const { label } of args.options) {
			await userEvent.click(canvas.getByRole('combobox'));
			await userEvent.click(canvas.getByRole('option', { name: label }));
			await userEvent.click(canvas.getByRole('combobox'));
			await expect(canvas.getByRole('option', { name: label })).toHaveAttribute(
				'aria-selected',
				'true'
			);
			widths.push(canvas.getByRole('listbox').getBoundingClientRect().width);
			await userEvent.keyboard('{Escape}');
		}
		// 굵기에 따라 글자 간격이 0.1px쯤 다르다. 눈에 보이는 차이만 막는다.
		await expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(0.5);
	}}
>
	{#snippet template(args)}{@render picker(args)}{/snippet}
</Story>

<style>
	.row {
		display: flex;
		gap: var(--space-3);
		align-items: flex-start;
		min-height: 220px;
	}

	.end {
		justify-content: flex-end;
	}
</style>
