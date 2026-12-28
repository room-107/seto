import { describe, expect, it } from 'vitest';
import type { PackageSummary } from '#lib/data/types.ts';
import { MAX_NEARBY, nearbyPackages } from './nearby.ts';

const summary = (slug: string, more: Partial<PackageSummary> = {}): PackageSummary => ({
	ecosystem: 'npm',
	slug,
	name: slug,
	role: 'frontend',
	latest: '1.0.0',
	latestReleased: '2026-01-01',
	latestSeverity: 'none',
	latestCount: 0,
	total: 0,
	stableCount: 1,
	prereleaseCount: 0,
	ids: [],
	related: { count: 0, vulnerabilities: 0 },
	registryUrl: 'https://example.com',
	...more
});

const slugs = (current: PackageSummary, packages: PackageSummary[]) =>
	nearbyPackages(current, packages).map(({ slug }) => slug);

describe('nearbyPackages', () => {
	it('자기 다음 것부터 한 바퀴 돌고 자기는 뺀다', () => {
		const [a, b, c] = [summary('a'), summary('b'), summary('c')];
		expect(slugs(b, [a, b, c])).toEqual(['c', 'a']);
	});

	it('이름이 같은 것, 역할과 언어가 같은 것, 역할만 같은 것 순이고 역할이 다르면 넣지 않는다', () => {
		const redis = summary('redis-js', { name: 'redis' });
		const packages = [
			redis,
			summary('python', { ecosystem: 'pypi' }),
			summary('other-role', { role: 'backend' }),
			summary('script'),
			summary('redis', { ecosystem: 'db', name: 'Redis', role: 'database' })
		];
		expect(slugs(redis, packages)).toEqual(['redis', 'script', 'python']);
	});

	it('언어가 없는 제품은 어느 언어의 패키지와도 이어진다', () => {
		const server = summary('server', { ecosystem: 'db' });
		const packages = [summary('script'), summary('python', { ecosystem: 'pypi' }), server, summary('web')];
		expect(slugs(packages[0], packages)).toEqual(['server', 'web', 'python']);
		expect(slugs(server, packages)).toEqual(['web', 'script', 'python']);
	});

	it('정해진 수까지만 고른다', () => {
		const packages = Array.from({ length: MAX_NEARBY + 5 }, (_, index) => summary(`p${index}`));
		expect(slugs(packages[0], packages)).toHaveLength(MAX_NEARBY);
	});
});
