<!-- 파일을 놓거나 고르는 자리. 놓는 일은 화면 전체가 받으므로 여기서는 모양만 바꾼다. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { Button } from '#lib/design/index.ts';
	import { useMessages } from '#lib/i18n/index.ts';
	import DropArt from './DropArt.svelte';
	import SupportedFiles from './SupportedFiles.svelte';

	type Props = {
		/** 화면 위로 파일을 끌고 있다. */
		over: boolean;
		onfiles: (files: File[]) => void;
		/** 파일 선택 옆에 두는 버튼. */
		children: Snippet;
	};

	let { over, onfiles, children }: Props = $props();

	const m = useMessages();

	let input: HTMLInputElement | undefined;
	const bindInput: Attachment<HTMLInputElement> = (element) => {
		input = element;
	};
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (키보드는 안의 "파일 선택" 버튼을 쓴다) -->
<div
	class={['drop', { over }]}
	onclick={(event) => {
		if (!(event.target as Element).closest('button')) input?.click();
	}}
>
	<DropArt {over} />
	<h2>
		{#if over}
			{m.check.drop.over}
		{:else}
			<span class="wide-only">{m.check.drop.title}</span>
			<span class="narrow-only">{m.check.drop.titleNarrow}</span>
		{/if}
	</h2>
	<p class="files">
		<span class="wide-only">
			{m.check.drop.files('docker-compose.yml, Dockerfile, package.json, pom.xml')}
		</span>
		<span class="narrow-only">{m.check.drop.files('docker-compose.yml, package.json')}</span>
		<SupportedFiles />
	</p>
	<div class="actions">
		<Button variant="primary" onclick={() => input?.click()}>{m.check.drop.choose}</Button>
		{@render children()}
	</div>
</div>
<input
	{@attach bindInput}
	type="file"
	multiple
	hidden
	onchange={(event) => {
		const files = [...(event.currentTarget.files ?? [])];
		event.currentTarget.value = '';
		if (files.length) onfiles(files);
	}}
/>

<style>
	.drop {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding: var(--space-5);
		border: 1px dashed var(--color-border-strong);
		border-radius: var(--radius-lg);
		color: var(--color-text-muted);
		text-align: center;
		cursor: pointer;
	}

	.drop:hover {
		background: var(--color-surface-hover);
	}

	h2 {
		color: var(--color-text);
	}

	.files {
		margin-top: var(--space-1-5);
	}

	.files > :global(.anchor) {
		margin-left: var(--space-2);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		justify-content: center;
		margin-top: var(--space-6);
	}

	/* 끌고 있는 동안에는 누를 일이 없는 버튼만 숨기고 자리는 그대로 둔다. */
	.over {
		background: var(--color-surface-hover);
		border-color: transparent;
		outline: 2px solid var(--color-accent);
		outline-offset: -1px;
	}

	.over .actions {
		visibility: hidden;
	}

	.narrow-only {
		display: none;
	}

	@media (max-height: 860px) and (min-width: 761px) {
		.actions {
			margin-top: var(--space-5);
		}
	}

	@media (max-width: 760px) {
		.drop {
			padding: var(--space-8) var(--space-3);
		}

		.wide-only {
			display: none;
		}

		.narrow-only {
			display: inline;
		}

		.files > :global(.anchor) {
			display: flex;
			justify-content: center;
			margin-top: var(--space-0-5);
			margin-left: 0;
		}
	}
</style>
