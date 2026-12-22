<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import { expect } from 'storybook/test';
	import Checkbox from './Checkbox.svelte';

	const { Story } = preview.meta({
		title: 'Components/Checkbox',
		component: Checkbox,
		tags: ['autodocs']
	});
</script>

<script lang="ts">
	let prerelease = $state(false);
</script>

<Story
	name="Prerelease toggle"
	play={async ({ canvas, userEvent }) => {
		const checkbox = canvas.getByRole('checkbox', { name: '프리릴리스' });
		await userEvent.click(checkbox);
		await expect(checkbox).toBeChecked();
	}}
>
	{#snippet template()}
		<div class="row">
			<Checkbox checked={prerelease} onchange={(checked) => (prerelease = checked)}>
				프리릴리스
			</Checkbox>
		</div>
	{/snippet}
</Story>

<style>
	.row {
		display: flex;
	}
</style>
