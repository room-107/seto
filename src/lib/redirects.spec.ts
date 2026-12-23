import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOCALES } from '#lib/i18n/locales.ts';

const rules = readFileSync('static/_redirects', 'utf8')
	.split('\n')
	.map((line) => line.trim())
	.filter((line) => line && !line.startsWith('#'))
	.map((line) => line.split(/\s+/)[0]);

describe('static/_redirects', () => {
	it('옛 주소 규칙은 언어 주소에서만 시작한다', () => {
		const old = rules.filter((source) => source !== '/s/*');
		expect(old.length).toBeGreaterThan(0);
		for (const source of old) {
			const first = source.split('/')[1];
			expect(LOCALES as readonly string[], source).toContain(first);
		}
	});

	// 별표 규칙보다 뒤에 적은 것은 모두 별표 규칙으로 세고, 100개를 넘으면 조용히 버린다.
	it('Cloudflare가 버리는 규칙이 없다', () => {
		const firstSplat = rules.findIndex((source) => source.includes('*'));
		expect(rules.slice(firstSplat).filter((source) => !source.includes('*'))).toEqual([]);
		expect(rules.length - firstSplat).toBeLessThanOrEqual(100);
		expect(firstSplat).toBeLessThanOrEqual(2000);
	});
});
