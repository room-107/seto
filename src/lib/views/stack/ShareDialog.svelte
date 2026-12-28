<!-- 점검 결과의 링크를 보여주고 복사한다. 무엇이 보이는지 먼저 알린다. -->
<script lang="ts">
	import { tick } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { Button, Dialog, Skeleton } from 'room-107-design-system';
	import { useMessages } from '#lib/i18n/index.ts';
	import { copyText } from '#lib/view/clipboard.ts';

	type Props = {
		open: boolean;
		/** 만드는 중일 수 있는 링크. 실패하지 않는다. */
		link?: Promise<string>;
		onclose: () => void;
		oncopied: () => void;
	};

	let { open, link, onclose, oncopied }: Props = $props();

	const m = useMessages();

	let box: HTMLElement | undefined;
	const bindBox: Attachment<HTMLElement> = (element) => {
		box = element;
	};

	/** 복사를 막는 브라우저에서는 직접 복사할 수 있게 링크를 골라 둔다. */
	async function copy() {
		if (!link) return;
		try {
			await copyText(link);
		} catch {
			await tick();
			if (box) getSelection()?.selectAllChildren(box);
			return;
		}
		onclose();
		oncopied();
	}
</script>

<Dialog.Root {open} narrow {onclose}>
	<Dialog.Header><Dialog.Title>{m.common.share}</Dialog.Title></Dialog.Header>
	<Dialog.Content>
		<p>{m.check.sharing.lead}</p>
		<div class="link" {@attach bindBox}>
			{#await link}<Skeleton height="1.55em" />{:then url}{url}{/await}
		</div>
	</Dialog.Content>
	<Dialog.Footer end>
		<Button variant="primary" onclick={copy}>{m.check.sharing.copy}</Button>
	</Dialog.Footer>
</Dialog.Root>

<style>
	p {
		color: var(--color-text);
	}

	.link {
		max-height: 150px;
		margin-top: var(--space-3);
		margin-bottom: var(--space-2);
		padding: var(--space-3);
		overflow: auto;
		border-radius: var(--radius-md);
		background: var(--color-surface-sunken);
		box-shadow: inset 0 0 0 1px var(--color-border);
		color: var(--color-text-secondary);
		font-size: var(--font-size-md);
		line-height: 1.55;
		word-break: break-all;
		user-select: all;
	}
</style>
