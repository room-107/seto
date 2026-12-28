<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { Panel, SkeletonTable } from 'room-107-design-system';
	import { useMessages } from '#lib/i18n/index.ts';

	type Props = { title: string; lead?: string; attach?: Attachment<HTMLElement> };

	let { title, lead, attach }: Props = $props();

	const m = useMessages();
</script>

<Panel>
	<h1 tabindex="-1" {@attach attach}>{title}</h1>
	{#if lead}<p>{lead}</p>{/if}
</Panel>
<Panel fill><SkeletonTable label={m.check.loading.label} head={false} /></Panel>

<style>
	h1:focus {
		outline: 0;
	}

	p {
		margin-top: var(--space-1);
		color: var(--color-text-muted);
	}
</style>
