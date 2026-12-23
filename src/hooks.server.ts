import type { Handle } from '@sveltejs/kit/hooks';
import { FALLBACK_LOCALE, isLocale } from '#lib/i18n/locales.ts';
import { THEME_SCRIPT } from '#lib/theme.ts';

/** 미리 만드는 HTML의 lang 속성을 그 페이지의 언어로 채우고, 테마를 정하는 스크립트를 넣는다. */
export const handle: Handle = ({ event, resolve }) => {
	const lang = isLocale(event.params.lang) ? event.params.lang : FALLBACK_LOCALE;
	return resolve(event, {
		transformPageChunk: ({ html }) =>
			html.replace('%lang%', lang).replace('%theme%', () => THEME_SCRIPT)
	});
};
