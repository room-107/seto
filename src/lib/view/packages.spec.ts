import { describe, expect, it } from 'vitest';
import type { IdIndex, PackageSummary } from '#lib/data/types.ts';
import { findPackages, nameParts } from './packages.ts';

function summary(
	ecosystem: PackageSummary['ecosystem'],
	name: string,
	role: PackageSummary['role'],
	ids: string[][] = []
): PackageSummary {
	return {
		ecosystem,
		slug: name,
		name,
		role,
		latest: '1.0.0',
		latestReleased: '2026-01-01',
		latestSeverity: 'none',
		latestCount: 0,
		total: ids.length,
		stableCount: 1,
		prereleaseCount: 0,
		ids,
		related: { count: 0, vulnerabilities: 0 },
		registryUrl: ''
	};
}

const packages = [
	summary('npm', 'next', 'frontend', [
		['CVE-2025-29927', 'GHSA-f82v-jwr5-mffw'],
		['CVE-2026-119346', 'GHSA-f3mh-rxg3-f5g2']
	]),
	summary('npm', 'express', 'backend', [['CVE-2024-29041', 'GHSA-rv95-896h-c2vc']]),
	summary('pypi', 'django', 'backend'),
	summary('db', 'PostgreSQL', 'database')
];
const ids: IdIndex = Object.fromEntries(packages.map((item) => [item.slug, item.ids]));
const names = (query: Parameters<typeof findPackages>[1]) =>
	findPackages(packages, query, ids).map((match) => match.summary.name);

describe('findPackages', () => {
	it('조건이 없으면 전부다', () => {
		expect(names({ q: '' })).toEqual(['next', 'express', 'django', 'PostgreSQL']);
	});

	it('역할로 거르면 언어와 상관없이 나온다', () => {
		expect(names({ q: '', role: 'backend' })).toEqual(['express', 'django']);
	});

	it('언어로 거르면 언어가 없는 데이터베이스는 빠진다', () => {
		expect(names({ q: '', lang: 'javascript' })).toEqual(['next', 'express']);
	});

	it('언어가 따로 적힌 대상은 저장소 종류와 상관없이 그 언어로 나온다', () => {
		const runtime = { ...summary('db', 'Python', 'runtime'), language: 'python' as const };
		const found = findPackages([...packages, runtime], { q: '', lang: 'python' });
		expect(found.map((match) => match.summary.name)).toEqual(['django', 'Python']);
	});

	it('역할과 언어를 함께 건다', () => {
		expect(names({ q: '', role: 'backend', lang: 'python' })).toEqual(['django']);
	});

	it('패키지명으로 찾는다', () => {
		expect(names({ q: 'EXP' })).toEqual(['express']);
	});

	it('화면 이름이 따로 있는 대상은 저장소의 패키지 이름으로도 찾는다', () => {
		const spring = {
			...summary('maven', 'Spring Framework', 'backend'),
			packages: ['org.springframework:spring-core', 'org.springframework:spring-webmvc']
		};
		const found = (q: string) =>
			findPackages([...packages, spring], { q }).map(
				(match) => match.summary.name
			);
		expect(found('spring-webmvc')).toEqual(['Spring Framework']);
		expect(found('spring framework')).toEqual(['Spring Framework']);
	});

	it('취약점 번호로 찾으면 맞은 번호를 함께 준다', () => {
		const [match] = findPackages(packages, { q: 'cve-2025' }, ids);
		expect(match.summary.name).toBe('next');
		expect(match.matchedIds).toEqual(['CVE-2025-29927']);
	});

	it('GHSA 번호로도 찾고 표시 번호를 돌려준다', () => {
		expect(findPackages(packages, { q: 'GHSA-rv95' }, ids)[0].matchedIds).toEqual(['CVE-2024-29041']);
	});

	it('번호 목록을 아직 받지 못했으면 번호 검색은 비어 있다', () => {
		expect(findPackages(packages, { q: 'CVE-2025' })).toEqual([]);
	});
});

describe('nameParts', () => {
	const texts = (name: string) => nameParts(name).map(({ text }) => text);

	it('바꿀 자리가 없는 긴 이름은 구분자 뒤에서 나누고, 이으면 원래 이름이다', () => {
		const name = 'org.apache.httpcomponents.client5:httpclient5';
		expect(texts(name)).toEqual(['org.', 'apache.', 'httpcomponents.', 'client5:', 'httpclient5']);
		expect(texts(name).join('')).toBe(name);
	});

	it('짧거나 붙임표에서 줄이 바뀌는 이름은 나누지 않는다', () => {
		for (const name of ['next', '@angular/core', 'org.apache.commons:commons-compress']) {
			expect(texts(name)).toEqual([name]);
		}
	});
});
