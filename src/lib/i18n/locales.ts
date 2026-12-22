export const LOCALES = ['ko', 'en', 'ja'] as const;

export type Locale = (typeof LOCALES)[number];

/** 취약점 제목과 요약의 번역이 있는 언어. 출처는 영어뿐이라 나머지 언어는 원문을 보여준다. */
export const TRANSLATED_LOCALES = ['ko', 'ja'] as const satisfies readonly Locale[];

/** 맞는 언어가 없을 때 쓰는 언어. */
export const FALLBACK_LOCALE: Locale = 'en';

/** 언어 선택 상자에 적는 이름. 각 언어의 말로 적는다. */
export const LOCALE_NAMES: Record<Locale, string> = {
	ko: '한국어',
	en: 'English',
	ja: '日本語'
};

export function isLocale(value: string | null | undefined): value is Locale {
	return LOCALES.some((locale) => locale === value);
}

/**
 * 보여줄 언어를 고른다. 사용자가 전에 고른 언어가 먼저고,
 * 없으면 브라우저가 선호하는 언어를 순서대로 본다(ko-KR은 ko로 읽는다).
 */
export function pickLocale(preferred: readonly string[], saved?: string | null): Locale {
	if (isLocale(saved)) return saved;
	for (const tag of preferred) {
		const language = tag.toLowerCase().split('-')[0];
		if (isLocale(language)) return language;
	}
	return FALLBACK_LOCALE;
}
