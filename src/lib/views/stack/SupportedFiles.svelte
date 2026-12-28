<!-- 올릴 수 있는 파일의 이름을 모두 보여주는 설명. -->
<script lang="ts">
	import { Tooltip } from 'room-107-design-system';
	import { useMessages } from '#lib/i18n/index.ts';
	import { SUPPORTED_FILES } from '#lib/stack/supported.ts';

	const m = useMessages();
</script>

<Tooltip>
	{#snippet trigger(describedBy)}
		<button type="button" class="all" aria-describedby={describedBy}>
			{m.check.drop.allFiles}
		</button>
	{/snippet}
	{#snippet content()}
		<span class="group">
			<strong>{m.check.kinds.server}</strong>
			<span>{SUPPORTED_FILES.server.join(', ')}</span>
		</span>
		<span class="group">
			<strong>{m.check.kinds.library}</strong>
			<span>{SUPPORTED_FILES.library.join(', ')}</span>
		</span>
	{/snippet}
</Tooltip>

<style>
	.all {
		font-weight: var(--font-weight-medium);
		color: var(--color-text-secondary);
		text-decoration: underline;
		text-decoration-color: var(--color-border-strong);
		text-underline-offset: 3px;
		cursor: help;
	}

	.all:hover {
		color: var(--color-text);
		text-decoration-color: currentColor;
	}

	.group {
		display: block;
		padding-block: var(--space-1);
	}

	.group strong {
		display: block;
		font-weight: var(--font-weight-semibold);
	}

	.group span {
		color: var(--color-on-accent-muted);
	}
</style>
