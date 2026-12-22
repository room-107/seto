<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import { brandIcons } from '../docs/fixtures.ts';
	import PackageLogo from './PackageLogo.svelte';

	const { Story } = preview.meta({
		title: 'Components/PackageLogo',
		component: PackageLogo,
		tags: ['autodocs'],
		argTypes: { size: { control: 'inline-radio', options: ['sm', 'lg'] } },
		args: { icon: brandIcons.next, size: 'sm' }
	});
</script>

<Story name="Brand icon" />

<Story name="Light tile" args={{ icon: brandIcons.vue }} />

<Story name="Large" args={{ size: 'lg' }} />

<Story name="Logo fallback" args={{ icon: undefined }} />

<Story name="Logo fallback large" args={{ icon: undefined, size: 'lg' }} />
