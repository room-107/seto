<!--
	없는 주소나 실패한 화면. 정적 사이트에서는 언어 주소 안의 없는 주소(/ko/없는-이름)도 여기로 온다.
	주소의 언어 칸을 먼저 보고, 없으면 갈림길과 같은 순서(전에 고른 언어, 브라우저 언어, 영어)로 고른다.
-->
<script lang="ts">
	import { browser } from '$app/env';
	import { page } from '$app/state';
	import {
		FALLBACK_LOCALE,
		LOCALES,
		pickLocale,
		readSavedLocale,
		type Locale
	} from '#lib/i18n/index.ts';
	import ErrorView from '#lib/views/ErrorView.svelte';
	import LocaleFrame from '#lib/views/LocaleFrame.svelte';

	const inPath = $derived(LOCALES.find((lang) => lang === page.url.pathname.split('/')[1]));
	const preferred: Locale = browser
		? pickLocale(navigator.languages, readSavedLocale())
		: FALLBACK_LOCALE;
	const locale = $derived(inPath ?? preferred);
</script>

<!-- 문구는 처음 그릴 때 한 번 읽으므로 언어가 바뀌면 통째로 다시 그린다. -->
{#key locale}
	<LocaleFrame {locale}><ErrorView status={page.status} /></LocaleFrame>
{/key}
