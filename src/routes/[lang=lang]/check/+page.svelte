<script lang="ts">
	import { browser } from '$app/env';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { useLocale, useMessages } from '#lib/i18n/index.ts';
	import { SITE_ORIGIN } from '#lib/site.ts';
	import { patchSearch, readCheckQuery, type QueryPatch } from '#lib/view/query.ts';
	import Seo from '#lib/views/Seo.svelte';
	import StackView from '#lib/views/stack/StackView.svelte';

	const m = useMessages();
	const lang = useLocale();

	const NO_PARAMS = new URLSearchParams();

	const query = $derived(readCheckQuery(browser ? page.url.searchParams : NO_PARAMS));
	const hash = $derived(browser ? page.url.hash : '');

	function patch(change: QueryPatch) {
		const { pathname, searchParams } = page.url;
		void goto(`${pathname}${patchSearch(searchParams, change)}${hash}`, {
			replace: true,
			reset: false
		});
	}
</script>

<Seo
	title={m.check.title}
	description={m.check.description}
	structured={{
		'@type': 'WebApplication',
		name: m.check.open,
		url: `${SITE_ORIGIN}/${lang}/check`,
		inLanguage: lang,
		description: m.check.description,
		applicationCategory: 'SecurityApplication',
		operatingSystem: 'Any',
		offers: { '@type': 'Offer', price: '0' }
	}}
/>

<!-- 미리 만든 화면은 빈 입력 화면이다. 브라우저에서는 주소에 맞는 화면을 다시 그린다. -->
{#if browser}
	<StackView {hash} {query} onpatch={patch} />
{:else}
	<StackView {hash} {query} onpatch={patch} />
{/if}
