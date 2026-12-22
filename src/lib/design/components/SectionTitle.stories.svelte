<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import Panel from './Panel.svelte';
	import SectionTitle from './SectionTitle.svelte';

	const { Story } = preview.meta({
		title: 'Components/SectionTitle',
		component: SectionTitle,
		tags: ['autodocs'],
		args: { title: '버전' },
		render: template
	});
</script>

{#snippet template(args: { title: string; count?: number })}
	<Panel><SectionTitle {...args} /></Panel>
{/snippet}

<Story name="Title only" />

<Story name="With count" args={{ count: 13 }} />
