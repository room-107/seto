<!-- 내 스택 점검. 주소의 # 뒤나 s에 공유한 스택이 있으면 공유받은 결과를, 아니면 내 스택을 연다. -->
<script lang="ts">
	import { useLocale } from '#lib/i18n/index.ts';
	import { createStackClient } from '#lib/stack/client.ts';
	import { isShare } from '#lib/stack/share.ts';
	import type { CheckQuery, QueryPatch } from '#lib/view/query.ts';
	import StackOwn from './StackOwn.svelte';
	import StackShared from './StackShared.svelte';

	type Props = {
		hash: string;
		query: CheckQuery;
		onpatch: (patch: QueryPatch) => void;
	};

	let { hash, query, onpatch }: Props = $props();

	const client = createStackClient(useLocale());
</script>

<main class="container fill">
	{#if isShare(hash) || query.share}
		<StackShared {hash} {client} {query} {onpatch} />
	{:else}
		<StackOwn {client} {query} {onpatch} />
	{/if}
</main>
