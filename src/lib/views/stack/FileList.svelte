<!-- 스택을 찾은 파일. 손으로 넣은 것은 그렇게 적는다. 첫 경로만 다 적고, 더 있으면 그 수에 전체 목록을 붙인다. -->
<script lang="ts">
	import { Tooltip } from 'room-107-design-system';
	import { useMessages } from '#lib/i18n/index.ts';
	import { wrappable } from '../cells.svelte';
	import { filesText } from './text.ts';

	let { files }: { files: string[] } = $props();

	const m = useMessages();

	const SHOWN_IN_HINT = 30;
</script>

{#if files.length}{@render wrappable(files[0])}{:else}{m.check.addedByHand}{/if}
{#if files.length > 1}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (목록을 보려다 줄이 열리지 않게 막기만 한다) -->
	<span class="more" onclick={(event) => event.stopPropagation()}>
		<Tooltip>
			{m.check.result.moreFiles(files.length - 1)}
			{#snippet content()}{filesText(files, m, SHOWN_IN_HINT)}{/snippet}
		</Tooltip>
	</span>
{/if}

<style>
	.more {
		white-space: nowrap;
	}
</style>
