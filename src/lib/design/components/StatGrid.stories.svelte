<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import Panel from './Panel.svelte';
	import SeverityBadge from './SeverityBadge.svelte';
	import StatGrid from './StatGrid.svelte';

	const { Story } = preview.meta({
		title: 'Components/StatGrid',
		component: StatGrid,
		tags: ['autodocs']
	});
</script>

{#snippet severity()}<SeverityBadge level="moderate" />{/snippet}
{#snippet cvss()}6.3{/snippet}
{#snippet epss()}0.4%{/snippet}
{#snippet published()}2026-11-19{/snippet}

<Story name="Vulnerability facts">
	{#snippet template()}
		<Panel>
			<StatGrid
				stats={[
					{ label: '심각도', value: severity },
					{ label: 'CVSS 4.0', value: cvss },
					{ label: 'EPSS', value: epss, note: '상위 62%' },
					{ label: '공개일', value: published }
				]}
			/>
		</Panel>
	{/snippet}
</Story>
