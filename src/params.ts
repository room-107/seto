import { defineParams } from '@sveltejs/kit/params';
import { isLocale } from '#lib/i18n/locales.ts';

export const params = defineParams({
	/** 주소의 첫 칸이 지원하는 언어일 때만 언어 주소로 본다. */
	lang: (param) => (isLocale(param) ? param : undefined)
});
