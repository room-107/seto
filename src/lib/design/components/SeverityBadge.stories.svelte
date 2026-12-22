<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import { SEVERITY_LEVELS } from '#lib/severity.ts';
	import SeverityBadge from './SeverityBadge.svelte';

	const { Story } = preview.meta({
		title: 'Components/SeverityBadge',
		component: SeverityBadge,
		tags: ['autodocs'],
		argTypes: { level: { control: 'select', options: SEVERITY_LEVELS } },
		args: { level: 'critical' }
	});
</script>

<Story name="Critical" />

<Story name="Unknown" args={{ level: 'unknown' }} />

<Story name="None" args={{ level: 'none' }} />

<Story name="All levels" asChild>
	<div class="row">
		{#each SEVERITY_LEVELS as level (level)}
			<SeverityBadge {level} />
		{/each}
	</div>
</Story>

<style>
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-3);
		align-items: center;
	}
</style>
