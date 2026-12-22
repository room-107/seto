<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import Icon, { ICON_NAMES } from './Icon.svelte';

	const { Story } = preview.meta({
		title: 'Components/Icon',
		component: Icon,
		tags: ['autodocs'],
		argTypes: { name: { control: 'select', options: ICON_NAMES } },
		args: { name: 'search' }
	});
</script>

<Story name="Single" />

<Story name="All icons" asChild>
	<ul>
		{#each ICON_NAMES as name (name)}
			<li><Icon {name} />{name}</li>
		{/each}
	</ul>
</Story>

<style>
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
		gap: var(--space-3);
	}

	li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--color-text-secondary);
	}
</style>
