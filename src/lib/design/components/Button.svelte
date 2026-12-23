<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		/** primary는 한 자리에 하나만 두는 주된 버튼이다. quiet는 본문보다 앞서지 않는 글자 버튼이다. */
		variant?: 'outline' | 'primary' | 'text' | 'quiet';
		href?: string;
		external?: boolean;
		type?: 'button' | 'submit';
		/** 폼 밖에 둔 제출 버튼이 보낼 폼의 id. */
		form?: string;
		/** 보이는 글자만으로 무엇을 하는지 알 수 없을 때 보조 기술이 읽는 이름. */
		label?: string;
		/** 누르면 모달이 열린다. */
		opensDialog?: boolean;
		onclick?: (event: MouseEvent) => void;
		children: Snippet;
	};

	let {
		variant = 'outline',
		href,
		external = false,
		type = 'button',
		form,
		label,
		opensDialog = false,
		onclick,
		children
	}: Props = $props();

	const className = $derived(
		{
			outline: 'control',
			primary: 'control primary',
			text: 'text',
			quiet: 'text quiet'
		}[variant]
	);
</script>

{#if href}
	<a
		class={className}
		{href}
		target={external ? '_blank' : undefined}
		rel={external ? 'noopener' : undefined}
		{onclick}
	>
		{@render children()}
	</a>
{:else}
	<button
		{type}
		{form}
		class={className}
		aria-label={label}
		aria-haspopup={opensDialog ? 'dialog' : undefined}
		{onclick}
	>
		{@render children()}
	</button>
{/if}

<style>
	.control {
		white-space: nowrap;
	}

	a.control {
		text-decoration: none;
	}

	.primary {
		background: var(--color-accent);
		color: var(--color-on-accent);
		box-shadow: none;
	}

	.primary:hover {
		background: var(--color-accent);
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.text {
		font-weight: var(--font-weight-semibold);
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	.quiet {
		font-weight: var(--font-weight-medium);
		color: var(--color-text-secondary);
		text-decoration-color: var(--color-border-strong);
	}

	.quiet:hover {
		color: var(--color-text);
		text-decoration-color: currentColor;
	}
</style>
