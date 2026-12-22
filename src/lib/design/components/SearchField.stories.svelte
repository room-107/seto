<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import { expect, fn } from 'storybook/test';
	import SearchField from './SearchField.svelte';

	const { Story } = preview.meta({
		title: 'Components/SearchField',
		component: SearchField,
		tags: ['autodocs'],
		argTypes: { grow: { control: 'boolean' } },
		args: { label: '버전 또는 CVE 번호', value: '', oninput: fn() }
	});
</script>

<script lang="ts">
	let query = $state('');
</script>

<Story
	name="Default"
	play={async ({ canvas, userEvent, args }) => {
		const input = canvas.getByRole('searchbox', { name: '버전 또는 CVE 번호' });
		await userEvent.type(input, 'CVE-2026');
		await expect(input).toHaveValue('CVE-2026');
		await expect(args.oninput).toHaveBeenLastCalledWith('CVE-2026');
		await expect(canvas.getByText('검색어: CVE-2026')).toBeVisible();
	}}
>
	{#snippet template(args)}
		<div class="row">
			<SearchField
				label={args.label}
				value={query}
				oninput={(value) => {
					query = value;
					args.oninput(value);
				}}
			/>
			<span class="muted">검색어: {query}</span>
		</div>
	{/snippet}
</Story>

<style>
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		align-items: center;
	}
</style>
