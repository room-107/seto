<!-- 한 언어의 화면 틀. 이 아래의 컴포넌트는 이 언어의 문구를 쓴다. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { browser } from '$app/env';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { FONT_STYLESHEETS } from 'room-107-design-system/fonts';
	import { FLAGS, type FlagCode } from 'room-107-design-system/flags';
	import { Logo, MESSAGES as DESIGN_MESSAGES, Select, setMessages } from 'room-107-design-system';
	import {
		LOCALES,
		LOCALE_NAMES,
		MESSAGES,
		saveLocale,
		setLocale,
		type Locale
	} from '#lib/i18n/index.ts';
	import { localizedPath } from '#lib/i18n/paths.ts';
	import { chooseTheme, currentTheme, THEMES, type Theme } from '#lib/theme.ts';
	import NoticeDialog from './NoticeDialog.svelte';
	import SiteFooter from './SiteFooter.svelte';

	type Props = { locale: Locale; children: Snippet };

	let { locale, children }: Props = $props();

	// svelte-ignore state_referenced_locally (언어가 바뀌면 이 컴포넌트를 새로 만든다)
	setLocale(locale);
	// svelte-ignore state_referenced_locally
	setMessages(DESIGN_MESSAGES[locale]);
	// svelte-ignore state_referenced_locally
	const m = MESSAGES[locale];

	/** 미리 만든 HTML의 lang은 서버 훅이 채운다. 브라우저에서 언어를 옮겼을 때는 여기서 맞춘다. */
	const markDocumentLanguage = () => {
		document.documentElement.lang = locale;
	};

	/** 언어 목록에 붙이는 국기. 영어는 미국 국기를 쓴다. */
	const FLAG_OF: Record<Locale, FlagCode> = { ko: 'kr', en: 'us', ja: 'jp' };

	let theme = $state<Theme>(browser ? currentTheme() : 'system');

	const home = (lang: Locale) => resolve('/[lang=lang]', { lang });

	/** 보던 화면과 필터를 그대로 둔 채 언어만 바꾼다. 고른 언어는 다음 방문에도 쓴다. */
	function switchTo(next: Locale) {
		saveLocale(next);
		const { pathname, search, hash } = page.url;
		// 언어 주소 밖(없는 주소의 안내 화면)에서는 바꿀 경로가 없으니 그 언어의 첫 화면으로 간다.
		const inLocale = pathname === `/${locale}` || pathname.startsWith(`/${locale}/`);
		void goto(inLocale ? `${localizedPath(pathname, locale, next)}${search}${hash}` : home(next));
	}
</script>

<svelte:head>
	<link rel="stylesheet" href={FONT_STYLESHEETS[locale]} />
</svelte:head>

<!-- 내용이 짧아도 푸터가 화면 맨 아래에 놓이도록 머리, 내용, 푸터를 세 줄로 나눈다. -->
<div class="frame">
	<header {@attach markDocumentLanguage}>
		<div class="container">
			<a class="brand" href={home(locale)}><Logo />SETO</a>
			<div class="actions">
				<NoticeDialog />
				<Select
					icon="moon"
					label={m.site.theme}
					options={THEMES.map((value) => ({ value, label: m.site.themes[value] }))}
					value={theme}
					onchange={(next) => {
						theme = next;
						chooseTheme(next);
					}}
				/>
				<Select
				icon="globe"
				label={m.site.language}
				options={LOCALES.map((value) => ({
					value,
					label: LOCALE_NAMES[value],
					image: FLAGS[FLAG_OF[value]]
				}))}
				value={locale}
				onchange={switchTo}
				/>
			</div>
		</div>
	</header>

	<div class="content">{@render children()}</div>

	<SiteFooter />
</div>

<style>
	.frame {
		display: grid;
		grid-template-rows: auto 1fr auto;
		min-height: 100dvh;
	}

	/* 좁은 내용이 줄을 벗어나 넓어지지 않게 한다. */
	.content {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.container {
		display: flex;
		gap: var(--space-2);
		align-items: center;
		justify-content: space-between;
		min-height: 60px;
	}

	.actions {
		display: flex;
		align-items: center;
	}

	.brand {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		font-weight: var(--font-weight-bold);
		font-size: var(--font-size-lg);
		text-decoration: none;
	}

	/* 좁은 화면에서도 로고 옆에 작게 둔다. */
	.container :global(.select) {
		flex: none;
	}


	@media (max-width: 760px) {
		.container {
			padding-inline: var(--gutter);
		}
	}
</style>
