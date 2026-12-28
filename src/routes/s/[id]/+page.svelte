<!-- 짧은 공유 링크. 갈림길(/)과 같은 순서로 언어를 골라 그 언어의 점검 화면으로 보낸다. -->
<script lang="ts">
	import { browser } from '$app/env';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { Logo } from 'room-107-design-system';
	import { FALLBACK_LOCALE, MESSAGES, pickLocale, readSavedLocale } from '#lib/i18n/index.ts';
	import SocialPreview from '#lib/views/SocialPreview.svelte';

	const { check, site } = MESSAGES[FALLBACK_LOCALE];

	if (browser) {
		const lang = pickLocale(navigator.languages, readSavedLocale());
		// 미리 만든 화면 하나를 같이 쓰므로 번호는 params가 아니라 주소에서 읽는다.
		const [, , id = ''] = location.pathname.slice(resolve('/').length - 1).split('/');
		const search = new URLSearchParams({ s: id });
		void goto(`${resolve('/[lang=lang]/check', { lang })}?${search}`, { replace: true });
	}
</script>

<svelte:head>
	<title>{check.title}</title>
	<meta name="description" content={check.description} />
	<meta name="robots" content="noindex" />
</svelte:head>

<SocialPreview
	title={check.title}
	description={check.description}
	locale={FALLBACK_LOCALE}
	imageAlt={site.ogImageAlt}
/>

<main class="container"><Logo /></main>

<style>
	main {
		padding-block: var(--space-6);
	}
</style>
