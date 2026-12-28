import { describe, expect, it } from 'vitest';
import type { PackageSummary } from '#lib/data/types.ts';
import { changedUrls } from './changed.ts';

const summary = (slug: string, more: Partial<PackageSummary> = {}): PackageSummary => ({
	ecosystem: 'npm',
	slug,
	name: slug,
	role: 'common',
	latest: '1.0.0',
	latestReleased: '2026-01-01',
	latestSeverity: 'none',
	latestCount: 0,
	total: 1,
	stableCount: 1,
	prereleaseCount: 0,
	recent: { id: 'CVE-1', published: '2026-01-02' },
	ids: [],
	related: { count: 0, vulnerabilities: 0 },
	registryUrl: 'https://example.com',
	...more
});

const URLS = ['', '/check', '/next', '/@sveltejs/kit'].flatMap((path) =>
	['ko', 'en'].map((lang) => `https://example.com/${lang}${path}`)
);
const before = { packages: [summary('next'), summary('@sveltejs/kit')] };

describe('changedUrls', () => {
	it('보이는 값이 바뀐 패키지의 모든 언어 주소와 홈을 고른다', () => {
		const after = { packages: [summary('next'), summary('@sveltejs/kit', { total: 2 })] };
		expect(changedUrls(URLS, before, after)).toEqual([
			'https://example.com/ko',
			'https://example.com/en',
			'https://example.com/ko/@sveltejs/kit',
			'https://example.com/en/@sveltejs/kit'
		]);
	});

	it('새로 생긴 패키지도 고른다', () => {
		expect(changedUrls(URLS, { packages: [summary('next')] }, before)).toContain(
			'https://example.com/ko/@sveltejs/kit'
		);
	});

	it('화면에 적지 않는 값만 바뀌면 아무것도 고르지 않는다', () => {
		const after = { packages: [summary('next', { prereleaseCount: 9 }), summary('@sveltejs/kit')] };
		expect(changedUrls(URLS, before, after)).toEqual([]);
	});
});
