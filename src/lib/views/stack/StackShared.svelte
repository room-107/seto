<!-- 링크로 받은 스택을 지금의 데이터로 다시 점검한 화면. -->
<script lang="ts">
	import { untrack } from 'svelte';
	import { resolve } from '$app/paths';
	import { Button, Panel } from '#lib/design/index.ts';
	import { useLocale, useMessages } from '#lib/i18n/index.ts';
	import type { StackClient } from '#lib/stack/client.ts';
	import { slugsOf } from '#lib/stack/items.ts';
	import { LibraryChecker } from '#lib/stack/library-checks.svelte.ts';
	import { buildReport } from '#lib/stack/report.ts';
	import { decodeShare } from '#lib/stack/share.ts';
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

	// 링크를 만든 사람이 파일을 올렸는지 알 수 없어, 누르기 전에는 이름을 보내지 않는다.
	const libraries = untrack(() => new LibraryChecker(client));

	let attempt = $state(0);

	async function open(link: string) {
		const catalog = await client.catalog();
		const shared = decodeShare(link, catalog);
		if (!shared) return undefined;
		const data = await client.products(slugsOf(shared.items));
		return {
			catalog,
			data,
			items: shared.items,
			notes: shared.incomplete ? [m.check.notes.incomplete] : []
		};
	}

	const opening = $derived.by(() => {
		void attempt;
		return open(hash);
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
			onask={() => libraries.check(result.items)}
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
