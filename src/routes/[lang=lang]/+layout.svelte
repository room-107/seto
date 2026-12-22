<script lang="ts">
	import LocaleFrame from '#lib/views/LocaleFrame.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<!-- 문구는 처음 그릴 때 한 번 읽으므로 언어가 바뀌면 통째로 다시 그린다. -->
{#key data.lang}
	<LocaleFrame locale={data.lang}>{@render children()}</LocaleFrame>
{/key}
