<script lang="ts">
	import { browser } from '$app/env';
	import { goto } from '$app/navigation';
	import { asset } from '$app/paths';
	import { page } from '$app/state';
	import { loadJson } from '#lib/data/load.ts';
	import type { PackageData } from '#lib/data/types.ts';
	import { useLocale, useMessages } from '#lib/i18n/index.ts';
	import { TRANSLATED_LOCALES } from '#lib/i18n/locales.ts';
	import { SITE_ORIGIN, feedUrl } from '#lib/site.ts';
	import { describePackage } from '#lib/view/describe-package.ts';
	import { localize, type TranslatedTexts } from '#lib/view/localize.ts';
	import { patchSearch, readPackageQuery, type QueryPatch } from '#lib/view/query.ts';
	import PackageView from '#lib/views/PackageView.svelte';
	import Seo from '#lib/views/Seo.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const m = useMessages();
	const lang = useLocale();

	const NO_PARAMS = new URLSearchParams();

	const fetchPackage = (path: string) =>
		loadJson<PackageData>(asset(path as Parameters<typeof asset>[0]));

	/** 취약점 제목과 요약의 번역. 번역이 없는 언어나 패키지는 원문을 보여주므로 실패해도 넘어간다. */
	async function fetchTranslations(path: string): Promise<TranslatedTexts> {
		if (!TRANSLATED_LOCALES.some((locale) => locale === lang)) return {};
		const file = path.replace('/data/', `/data/i18n/${lang}/`);
		try {
			return await loadJson<TranslatedTexts>(asset(file as Parameters<typeof asset>[0]));
		} catch {
			return {};
		}
	}

	async function loadPackage(path: string): Promise<PackageData> {
		const [pkg, texts] = await Promise.all([fetchPackage(path), fetchTranslations(path)]);
		return localize(pkg, texts);
	}

	// 빌드 중에는 쿼리를 읽을 수 없고 버전 목록도 받지 않는다. 미리 만든 화면에는 머리만 들어간다.
	const params = $derived(browser ? page.url.searchParams : NO_PARAMS);
	const query = $derived(readPackageQuery(params));
	const loading = $derived(browser ? loadPackage(data.dataPath) : undefined);

	const title = $derived(
		query.view === 'compare' && query.from && query.to
			? m.compare.pageTitle(data.label, query.from, query.to)
			: query.view === 'dependencies' && data.summary.bom
				? m.dependencies.pageTitle(data.label, query.bom || data.summary.latest)
				: m.package.title(data.label)
	);

	const hrefOf = (change: QueryPatch) =>
		`${page.url.pathname}${patchSearch(params, change)}`;

	function patch(change: QueryPatch) {
		void goto(hrefOf(change), {
			replace: true,
			reset: false
		});
	}
</script>

<Seo
	{title}
	description={describePackage(data.summary, m)}
	feed={{ title: m.feed.title(data.summary.name), url: feedUrl(lang, data.summary.slug) }}
	structured={{
		'@type': 'BreadcrumbList',
		itemListElement: [
			{ '@type': 'ListItem', position: 1, name: 'SETO', item: `${SITE_ORIGIN}/${lang}` },
			{
				'@type': 'ListItem',
				position: 2,
				name: data.label,
				item: `${SITE_ORIGIN}/${lang}/${data.summary.slug}`
			}
		]
	}}
/>

{#if loading}
	{#await loading}
		<PackageView summary={data.summary} label={data.label} {title} icon={data.icon} recent={data.recent} {query} onpatch={patch} {hrefOf} />
	{:then pkg}
		<PackageView summary={data.summary} label={data.label} {title} icon={data.icon} recent={data.recent} data={pkg} {query} onpatch={patch} {hrefOf} />
	{:catch}
		<PackageView summary={data.summary} label={data.label} {title} icon={data.icon} recent={data.recent} failed {query} onpatch={patch} {hrefOf} />
	{/await}
{:else}
	<PackageView summary={data.summary} label={data.label} {title} icon={data.icon} recent={data.recent} {query} onpatch={patch} {hrefOf} />
{/if}
