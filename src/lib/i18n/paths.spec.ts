import { describe, expect, it } from 'vitest';
import { localizedPath } from './paths.ts';

describe('localizedPath', () => {
	it('언어 칸만 바꾸고 나머지 경로는 둔다', () => {
		expect(localizedPath('/ko/next', 'ko', 'ja')).toBe('/ja/next');
		expect(localizedPath('/ko/@sveltejs/kit', 'ko', 'en')).toBe('/en/@sveltejs/kit');
		expect(localizedPath('/ko', 'ko', 'en')).toBe('/en');
	});

	it('사이트가 하위 경로에 있어도 언어 칸을 찾는다', () => {
		expect(localizedPath('/seto/ko/next', 'ko', 'ja')).toBe('/seto/ja/next');
	});
});
