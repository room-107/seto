<!--
	검색엔진과 링크 미리보기(오픈그래프, X 카드)에 쓰는 머리 태그. 페이지마다 한 번 둔다.
	주소는 쿼리를 뺀 기본 주소다. 필터를 건 주소를 공유해도 미리보기는 같은 화면을 가리킨다.
-->
<script lang="ts">
	import { page } from '$app/state';
	import {
		FALLBACK_LOCALE,
		LOCALES,
		useLocale,
		useMessages,
		type Locale
	} from '#lib/i18n/index.ts';
	import { localizedPath } from '#lib/i18n/paths.ts';
	import { SITE_ORIGIN } from '#lib/site.ts';
	import SocialPreview from './SocialPreview.svelte';

	type Props = {
		title: string;
		description: string;
		/** 구조화 데이터(schema.org). 검색 결과에 사이트 이름과 위치를 알린다. */
		structured?: Record<string, unknown>;
		/** 이 화면의 RSS 피드. 구독 앱이 화면 주소만으로 찾는다. */
		feed?: { title: string; url: string };
	};

	let { title, description, structured, feed }: Props = $props();

	const locale = useLocale();
	const m = useMessages();

	const urlOf = (lang: Locale) => `${SITE_ORIGIN}${localizedPath(page.url.pathname, locale, lang)}`;
	const canonical = $derived(urlOf(locale));
	// 글 안에 닫는 script 태그가 있어도 태그가 끊기지 않게 꺾쇠를 바꿔 적는다.
	const jsonLd = $derived(
		structured
			? JSON.stringify({ '@context': 'https://schema.org', ...structured }).replaceAll('<', '\\u003c')
			: undefined
	);
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<link rel="canonical" href={canonical} />
	{#each LOCALES as lang (lang)}
		<link rel="alternate" hreflang={lang} href={urlOf(lang)} />
	{/each}
	<link rel="alternate" hreflang="x-default" href={urlOf(FALLBACK_LOCALE)} />

	{#if feed}
		<link rel="alternate" type="application/rss+xml" title={feed.title} href={feed.url} />
	{/if}
	{#if jsonLd}
		<!-- eslint-disable-next-line svelte/no-at-html-tags (직접 만든 JSON이고 꺾쇠를 바꿔 적었다) -->
		{@html `<script type="application/ld+json">${jsonLd}</script>`}
	{/if}
</svelte:head>

<SocialPreview {title} {description} url={canonical} {locale} imageAlt={m.site.ogImageAlt} />
