<!-- 점검할 스택을 넣는 화면. 저장소 주소, 파일, 붙여넣기, 직접 추가 네 길이 있다. -->
<script lang="ts" module>
	/** 넣은 것을 점검하지 못한 까닭과 다시 고칠 칸. */
	export type InputProblem = { message: string; field: 'address' | 'files' | 'text' };
</script>

<script lang="ts">
	import type { Attachment } from 'svelte/attachments';
	import { Button, Panel } from '#lib/design/index.ts';
	import { useMessages } from '#lib/i18n/index.ts';
	import DropZone from './DropZone.svelte';

	type Props = {
		address: string;
		text: string;
		pasting: boolean;
		problem?: InputProblem;
		/** 화면 위로 파일을 끌고 있다. */
		over: boolean;
		onaddress: (address: string) => void;
		ontext: (text: string) => void;
		onpasting: (pasting: boolean) => void;
		onrepository: () => void;
		onfiles: (files: File[]) => void;
		onpaste: () => void;
		onadd: () => void;
	};

	let {
		address,
		text,
		pasting,
		problem,
		over,
		onaddress,
		ontext,
		onpasting,
		onrepository,
		onfiles,
		onpaste,
		onadd
	}: Props = $props();

	const m = useMessages();
	const id = $props.id();

	const addressProblem = $derived(problem?.field === 'address');

	/** 점검하지 못하면 고칠 칸으로 초점을 옮긴다. 같은 칸에서 거듭 틀려도 매번 옮긴다. */
	const focusOn = (field: InputProblem['field']): Attachment<HTMLElement> | undefined =>
		problem?.field === field ? (element) => element.focus() : undefined;

	const focusNow: Attachment<HTMLElement> = (element) => element.focus();

	let textField: HTMLTextAreaElement | undefined;
	const bindText: Attachment<HTMLTextAreaElement> = (element) => {
		textField = element;
	};

	let returning = $state(false);

	function togglePasting(next: boolean) {
		returning = !next;
		onpasting(next);
	}
</script>

<Panel>
	<div class="heading">
		<h1 tabindex="-1">{m.check.open}</h1>
		<Button variant="quiet" opensDialog onclick={onadd}>{m.check.addDirectly}</Button>
	</div>
	<p class="lead">{m.check.lead}</p>
	<form
		class="repository"
		novalidate
		onsubmit={(event) => {
			event.preventDefault();
			onrepository();
		}}
	>
		<input
			type="url"
			inputmode="url"
			autocomplete="off"
			autocapitalize="off"
			spellcheck="false"
			placeholder={m.check.repository}
			aria-label={m.check.repository}
			aria-invalid={addressProblem ? 'true' : undefined}
			aria-describedby={addressProblem ? `${id}-problem` : undefined}
			value={address}
			oninput={(event) => onaddress(event.currentTarget.value)}
			{@attach focusOn('address')}
		/>
		<Button type="submit">{m.check.submit}</Button>
	</form>
	{#if problem}
		<p
			class="alert"
			id="{id}-problem"
			role="alert"
			tabindex="-1"
			{@attach focusOn('files')}
		>
			{problem.message}
		</p>
	{/if}
</Panel>

<Panel fill>
	{#if pasting}
		<form
			class="paste"
			novalidate
			onsubmit={(event) => {
				event.preventDefault();
				if (text.trim()) onpaste();
				else textField?.focus();
			}}
		>
			<textarea
				aria-label={m.check.paste.label}
				aria-describedby={problem?.field === 'text' ? `${id}-problem` : undefined}
				placeholder={m.check.paste.placeholder}
				spellcheck="false"
				value={text}
				oninput={(event) => ontext(event.currentTarget.value)}
				{@attach bindText}
				{@attach focusNow}
				{@attach focusOn('text')}
			></textarea>
			<div class="actions">
				<Button onclick={() => togglePasting(false)}>{m.check.paste.cancel}</Button>
				<Button variant="primary" type="submit">{m.check.submit}</Button>
			</div>
		</form>
	{:else}
		<DropZone {over} {onfiles}>
			<span {@attach returning && ((element) => element.querySelector('button')?.focus())}>
				<Button onclick={() => togglePasting(true)}>{m.check.drop.paste}</Button>
			</span>
		</DropZone>
	{/if}
</Panel>

<style>
	.heading {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-4);
	}

	.heading > :global(:last-child) {
		flex: none;
	}

	h1:focus,
	.alert:focus {
		outline: 0;
	}

	.lead {
		margin-top: var(--space-1);
		color: var(--color-text-muted);
	}

	.repository {
		display: flex;
		gap: var(--space-2-5);
		margin-top: var(--space-5);
	}

	input,
	textarea {
		border: 0;
		border-radius: var(--radius-md);
		background: var(--color-surface-sunken);
		box-shadow: var(--shadow-field);
		font-size: var(--font-size-input);
	}

	input {
		flex: 1 1 320px;
		min-width: 0;
		height: var(--size-control);
		padding: 0 var(--space-3);
	}

	input::placeholder,
	textarea::placeholder {
		color: var(--color-text-subtle);
		opacity: 1;
	}

	input:focus,
	textarea:focus {
		outline: 2px solid var(--color-accent);
		outline-offset: 0;
		background: var(--color-surface);
	}

	.alert {
		margin-top: var(--space-2-5);
		font-weight: var(--font-weight-semibold);
		color: var(--color-critical-text);
	}

	.paste {
		flex: 1;
		display: flex;
		flex-direction: column;
	}

	textarea {
		flex: 1;
		display: block;
		width: 100%;
		min-height: 220px;
		margin-bottom: var(--space-2-5);
		padding: var(--space-3);
		line-height: 1.5;
		resize: none;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: var(--space-2);
	}
</style>
