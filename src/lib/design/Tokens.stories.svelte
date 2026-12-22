<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import TokenList from './docs/TokenList.svelte';

	const { Story } = preview.meta({
		title: 'Tokens',
		component: TokenList
	});
</script>

<Story name="Color" args={{ kind: 'color' }} />

<Story name="Typography" args={{ kind: 'font' }} />

<Story name="Spacing" args={{ kind: 'space' }} />

<Story name="Radius" args={{ kind: 'radius' }} />

<Story name="Shadow" args={{ kind: 'shadow' }} />

<Story name="Layout" args={{ kind: 'layout' }} />
