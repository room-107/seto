<script lang="ts">
	import { Button, Dialog, Icon, Panel } from 'room-107-design-system';
	import { useMessages } from '#lib/i18n/index.ts';
	import { shortPackageName } from '#lib/view/related.ts';

	type Props = { base: string[]; optional: string[]; hasIndependent: boolean };
	let { base, optional, hasIndependent }: Props = $props();
	const m = useMessages();
	let open = $state(false);

	function preview(names: string[]): string {
		const shown = names.slice(0, 2).map(shortPackageName).join(', ');
		return names.length > 2 ? m.package.scope.more(shown, names.length - 2) : shown;
	}
</script>

{#snippet modules(label: string, description: string, names: string[])}
	<section>
		<h3>{label}</h3>
		<p>{description}</p>
		<ul role="list">
			{#each names as name (name)}
				<li>{name}</li>
			{/each}
		</ul>
	</section>
{/snippet}

<Panel variant="notice" tag="div">
	<button class="scope" type="button" aria-haspopup="dialog" onclick={() => (open = true)}>
		<span class="groups">
			<strong class="label">{m.package.scope.label}</strong>
			<span><strong>{m.package.scope.base}:</strong> {preview(base)}</span>
			{#if optional.length}
				<span><strong>{m.package.scope.optional}:</strong> {preview(optional)}</span>
			{/if}
		</span>
		<span class="action">{m.package.scope.view} <Icon name="chevronRight" /></span>
	</button>
</Panel>

<Dialog.Root {open} onclose={() => (open = false)}>
	<Dialog.Header><Dialog.Title>{m.package.scope.label}</Dialog.Title></Dialog.Header>
	<Dialog.Content>
		<div class="sections">
			{@render modules(m.package.scope.base, m.package.scope.baseHelp, base)}
			{#if optional.length}
				{@render modules(m.package.scope.optional, m.package.scope.optionalHelp, optional)}
			{/if}
		</div>
	</Dialog.Content>
	{#if hasIndependent}
		<Dialog.Footer>
			<Button variant="text" href="#related" onclick={() => (open = false)}>
				{m.package.viewRelated}
			</Button>
		</Dialog.Footer>
	{/if}
</Dialog.Root>

<style>
	.scope {
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2) var(--space-4);
		text-align: start;
	}

	.groups {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2) var(--space-4);
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.label,
	.action {
		color: var(--color-text);
	}

	.action {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		white-space: nowrap;
	}

	.scope:hover .action {
		text-decoration: underline;
	}

	.sections {
		display: grid;
		gap: var(--space-5);
		overflow-wrap: anywhere;
	}

	.sections p {
		color: var(--color-text-secondary);
	}

	ul {
		list-style: disc;
		margin-top: var(--space-2);
		margin-inline-start: var(--space-4);
	}

	@media (max-width: 760px) {
		.groups {
			flex-direction: column;
		}
	}
</style>
