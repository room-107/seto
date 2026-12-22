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
		expect(rules.length).toBeGreaterThan(0);
		for (const source of rules) {
			const first = source.split('/')[1];
			expect(LOCALES as readonly string[], source).toContain(first);
		}
	});
});
