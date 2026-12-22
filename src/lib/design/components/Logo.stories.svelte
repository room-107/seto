<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import Logo from './Logo.svelte';

	const { Story } = preview.meta({
		title: 'Components/Logo',
		component: Logo,
		tags: ['autodocs'],
		argTypes: { size: { control: { type: 'number', min: 16, max: 128 } } },
		args: { size: 24 }
	});
</script>

<Story name="Header size" />

<Story name="Large" args={{ size: 96 }} />
