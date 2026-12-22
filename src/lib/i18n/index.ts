import { createContext } from 'svelte';
import { LOCALES, type Locale } from './locales.ts';
import { en } from './messages/en.ts';
import { ja } from './messages/ja.ts';
import { ko, type Messages } from './messages/ko.ts';

export { FALLBACK_LOCALE, LOCALES, LOCALE_NAMES, isLocale, pickLocale } from './locales.ts';
export type { Locale } from './locales.ts';
export type { Messages } from './messages/ko.ts';

export const MESSAGES: Record<Locale, Messages> = { ko, en, ja };

type I18n = { locale: Locale; messages: Messages };

const [getI18n, setContext, hasI18n] = createContext<I18n>();

/** 언어 주소의 레이아웃이 한 번 정한다. 언어가 바뀌면 그 아래를 새로 그린다. */
export function setLocale(locale: Locale): void {
	setContext({ locale, messages: MESSAGES[locale] });
}

/** 언어가 정해지지 않은 곳(Storybook, 단위 테스트)에서는 한국어다. */
export function useMessages(): Messages {
	return hasI18n() ? getI18n().messages : ko;
}

export function useLocale(): Locale {
	return hasI18n() ? getI18n().locale : LOCALES[0];
}

const STORAGE_KEY = 'seto-locale';

/** 저장소를 못 쓰는 브라우저 설정에서는 조용히 넘어간다. */
export function readSavedLocale(): string | null {
	try {
		return localStorage.getItem(STORAGE_KEY);
	} catch {
		return null;
	}
}

export function saveLocale(locale: Locale): void {
	try {
		localStorage.setItem(STORAGE_KEY, locale);
	} catch {
		// 저장하지 못해도 이번 이동에는 지장이 없다.
	}
}
