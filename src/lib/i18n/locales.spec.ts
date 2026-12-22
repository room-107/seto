import { describe, expect, it } from 'vitest';
import { pickLocale } from './locales.ts';

describe('pickLocale', () => {
	it('브라우저가 선호하는 언어 중 지원하는 첫 언어를 고른다', () => {
		expect(pickLocale(['ja-JP', 'en-US'])).toBe('ja');
		expect(pickLocale(['fr-FR', 'ko-KR', 'en'])).toBe('ko');
	});

	it('지역이 붙어 있어도 언어만 본다', () => {
		expect(pickLocale(['en-GB'])).toBe('en');
		expect(pickLocale(['KO'])).toBe('ko');
	});

	it('지원하는 언어가 없으면 영어다', () => {
		expect(pickLocale(['fr-FR', 'de'])).toBe('en');
		expect(pickLocale([])).toBe('en');
	});

	it('전에 고른 언어가 브라우저 설정보다 먼저다', () => {
		expect(pickLocale(['ko-KR'], 'ja')).toBe('ja');
	});

	it('저장된 값이 지원하지 않는 언어면 무시한다', () => {
		expect(pickLocale(['ko-KR'], 'fr')).toBe('ko');
		expect(pickLocale(['ko-KR'], null)).toBe('ko');
	});
});
