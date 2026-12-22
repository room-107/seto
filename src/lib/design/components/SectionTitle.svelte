<script lang="ts">
	type Props = { title: string; count?: number };

	let { title, count }: Props = $props();
</script>

<h2>
	{title}{#if count !== undefined}<span>{count}</span>{/if}
</h2>

<style>
	span {
		font-weight: var(--font-weight-medium);
		color: var(--color-text-subtle);
		margin-left: var(--space-1);
	}
</style>
