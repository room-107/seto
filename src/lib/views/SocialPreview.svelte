<!--
	링크 미리보기(오픈그래프, X 카드)에 쓰는 머리 태그. 카카오톡, 슬랙, 디스코드도 오픈그래프를 읽는다.
	미리보기 수집기는 스크립트를 실행하지 않으므로 미리 만든 HTML에 들어 있어야 한다.
-->
<script lang="ts">
	import { LOCALES, type Locale } from '#lib/i18n/index.ts';
	import { OG_LOCALES } from '#lib/i18n/paths.ts';
	import { SITE_ORIGIN } from '#lib/site.ts';

	type Props = {
		title: string;
		description: string;
		/** 이 화면의 대표 주소. 짧은 공유 링크처럼 주소마다 만들 수 없으면 적지 않는다. */
		url?: string;
		locale: Locale;
		imageAlt: string;
	};

	let { title, description, url, locale, imageAlt }: Props = $props();

	const OG_IMAGE = `${SITE_ORIGIN}/og.png`;
</script>

<svelte:head>
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content="SETO" />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	{#if url}<meta property="og:url" content={url} />{/if}
	<meta property="og:locale" content={OG_LOCALES[locale]} />
	{#each LOCALES.filter((lang) => lang !== locale) as lang (lang)}
		<meta property="og:locale:alternate" content={OG_LOCALES[lang]} />
	{/each}
	<meta property="og:image" content={OG_IMAGE} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content={imageAlt} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={OG_IMAGE} />
</svelte:head>
