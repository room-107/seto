import { LOCALES, type Locale } from './locales.ts';

/**
 * 같은 화면의 다른 언어 경로. 경로에서 언어 칸만 바꾼다.
 * 미리 만드는 동안 resolve()는 상대 경로를 돌려줘서, 절대 경로가 필요한 곳에는 이쪽을 쓴다.
 */
export function localizedPath(pathname: string, from: Locale, to: Locale): string {
	const at = pathname.indexOf(`/${from}`);
	if (at < 0) return pathname;
	return `${pathname.slice(0, at)}/${to}${pathname.slice(at + from.length + 1)}`;
}

/** 오픈그래프에 적는 언어 표기. */
export const OG_LOCALES: Record<Locale, string> = { ko: 'ko_KR', en: 'en_US', ja: 'ja_JP' };

export { LOCALES };
