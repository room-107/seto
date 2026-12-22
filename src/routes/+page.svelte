<!--
	갈림길. 전에 고른 언어, 브라우저 언어, 영어 순으로 보고 그 언어의 주소로 보낸다.
	스크립트가 꺼진 환경에서는 아래 링크로 고른다.
-->
<script lang="ts">
	import { browser } from '$app/env';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { Logo } from '#lib/design/index.ts';
	import {
		FALLBACK_LOCALE,
		LOCALES,
		LOCALE_NAMES,
		MESSAGES,
		pickLocale,
		readSavedLocale
	} from '#lib/i18n/index.ts';
	import { SITE_ORIGIN } from '#lib/site.ts';
	import SocialPreview from '#lib/views/SocialPreview.svelte';

	const preview = MESSAGES[FALLBACK_LOCALE].site;

	if (browser) {
		const lang = pickLocale(navigator.languages, readSavedLocale());
		void goto(`${resolve('/[lang=lang]', { lang })}${location.search}`, { replace: true });
	}
</script>

<!-- 검색에는 언어별 주소만 올린다. 이 주소를 공유했을 때의 미리보기는 기본 언어로 보여준다. -->
<svelte:head>
	<title>{preview.title}</title>
	<meta name="description" content={preview.description} />
	<meta name="robots" content="noindex" />
	{#each LOCALES as lang (lang)}
		<link rel="alternate" hreflang={lang} href="{SITE_ORIGIN}/{lang}" />
	{/each}
	<link rel="alternate" hreflang="x-default" href="{SITE_ORIGIN}/{FALLBACK_LOCALE}" />
</svelte:head>

<SocialPreview
	title={preview.title}
	description={preview.description}
	url="{SITE_ORIGIN}/"
	locale={FALLBACK_LOCALE}
	imageAlt={preview.ogImageAlt}
/>

<main class="container">
	<p class="brand"><Logo />SETO</p>
	<noscript>
		<p>{MESSAGES[FALLBACK_LOCALE].root.choose}</p>
		<ul>
			{#each LOCALES as lang (lang)}
				<li><a href={resolve('/[lang=lang]', { lang })} {lang}>{LOCALE_NAMES[lang]}</a></li>
			{/each}
		</ul>
	</noscript>
</main>

<style>
	main {
		padding-block: var(--space-6);
	}

	.brand {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		font-weight: var(--font-weight-bold);
		font-size: var(--font-size-lg);
	}

	ul {
		display: flex;
		gap: var(--space-4);
		margin-top: var(--space-2);
	}
</style>
