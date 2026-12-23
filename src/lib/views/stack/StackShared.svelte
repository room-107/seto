<!-- 링크로 받은 스택을 지금의 데이터로 다시 점검한 화면. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { Button, Panel } from '#lib/design/index.ts';
	import { useLocale, useMessages } from '#lib/i18n/index.ts';
	import type { StackClient } from '#lib/stack/client.ts';
	import { slugsOf, type StackItem } from '#lib/stack/items.ts';
	import { allowSending } from '#lib/stack/libraries.ts';
	import { LibraryChecker } from '#lib/stack/library-checks.svelte.ts';
	import { buildReport } from '#lib/stack/report.ts';
	import { loadShare } from '#lib/stack/share-link.ts';
	import { decodeShare, isShare } from '#lib/stack/share.ts';
	import type { CheckQuery, QueryPatch } from '#lib/view/query.ts';
	import StackLoading from './StackLoading.svelte';
	import StackResult from './StackResult.svelte';

	type Props = {
		hash: string;
		client: StackClient;
		query: CheckQuery;
		onpatch: (patch: QueryPatch) => void;
	};

	let { hash, client, query, onpatch }: Props = $props();

	const m = useMessages();
	const lang = useLocale();

	// 공유한 쪽이 확인을 마친 것은 열자마자 다시 확인한다. 나머지는 회사 안의 이름일 수 있어 누른 뒤에만 보낸다.
	const libraries = untrack(() => new LibraryChecker(client));

	let attempt = $state(0);
	/** 나머지도 보내도 된다고 했다. */
	let asked = false;
	const permitted = (items: StackItem[]) => (asked ? allowSending(items) : items);

	function ask(items: StackItem[]): Promise<void> {
		asked = true;
		return libraries.check(permitted(items));
	}

	/** 긴 링크는 주소에 스택이 다 적혀 있고, 짧은 링크는 번호로 받아 온다. */
	async function read(link: string, id: string): Promise<string> {
		return isShare(link) ? link : `#${(await loadShare(id)) ?? ''}`;
	}

	async function open(link: string, id: string) {
		const [catalog, stack] = await Promise.all([client.catalog(), read(link, id)]);
		const shared = decodeShare(stack, catalog);
		if (!shared) return undefined;
		const data = await client.products(slugsOf(shared.items));
		void libraries.check(permitted(shared.items));
		return {
			catalog,
			data,
			items: shared.items,
			notes: shared.incomplete ? [m.check.notes.incomplete] : []
		};
	}

	/** 필터를 바꿔도 다시 받지 않게 번호만 따로 본다. */
	const id = $derived(query.share);
	const opening = $derived.by(() => {
		void attempt;
		return open(hash, id);
	});
</script>

{#snippet failed(message: string)}
	<Panel fill>
		<h1>{m.check.result.shared}</h1>
		<p role="alert">{message}</p>
		<div class="actions">{@render next()}</div>
	</Panel>
{/snippet}

{#snippet next()}
	<Button href={resolve('/[lang=lang]/check', { lang })}>{m.check.open}</Button>
{/snippet}

{#await opening}
	<StackLoading title={m.check.result.shared} />
{:then result}
	{#if result}
		<StackResult
			title={m.check.result.shared}
			report={buildReport(result.items, result.data, result.catalog, libraries.results)}
			data={result.data}
			icons={result.catalog.icons}
			notes={result.notes}
			textsOf={client.texts}
			{query}
			{onpatch}
			onretry={() => attempt++}
			pending={libraries.pending}
			onask={() => ask(result.items)}
			onrecheck={() => void libraries.check(permitted(result.items))}
		/>
	{:else}
		{@render failed(m.check.errors.link)}
	{/if}
{:catch}
	{@render failed(m.check.errors.data)}
{/await}

<style>
	p {
		margin-top: var(--space-1);
		color: var(--color-critical-text);
		font-weight: var(--font-weight-semibold);
	}

	.actions {
		display: flex;
		margin-top: var(--space-5);
	}
</style>
