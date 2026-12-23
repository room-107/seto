import { describe, expect, it, vi } from 'vitest';
import { npmScheme } from '#lib/versions/npm.ts';
import type { GithubAdvisory } from './github-advisories.ts';
import type { SpringAdvisory } from './spring-advisories.ts';
import { fromGithubAdvisory, springRanges } from './vendor-supplement.ts';

vi.spyOn(console, 'log').mockImplementation(() => {});

type Entry = [name: string, range: string, patched?: string];

const advisory = (entries: Entry[], extra: Partial<GithubAdvisory> = {}): GithubAdvisory => ({
	ghsa_id: 'GHSA-aaaa-bbbb-cccc',
	cve_id: 'CVE-2026-0001',
	summary: 'Title',
	description: null,
	severity: 'medium',
	html_url: 'https://github.com/o/r/security/advisories/GHSA-aaaa-bbbb-cccc',
	published_at: '2026-12-01T00:00:00Z',
	updated_at: null,
	withdrawn_at: null,
	vulnerabilities: entries.map(([name, vulnerable_version_range, patched_versions]) => ({
		package: { name },
		vulnerable_version_range,
		patched_versions
	})),
	...extra
});

const rangesOf = (...entries: Entry[]) =>
	fromGithubAdvisory(advisory(entries), 'next', npmScheme)?.intervals;

describe('fromGithubAdvisory', () => {
	it('이 패키지의 공지를 검토 전 취약점으로 옮긴다', () => {
		expect(
			fromGithubAdvisory(advisory([['next', '>= 16.0.0, < 16.5.2', '16.5.2']]), 'next', npmScheme)
		).toMatchObject({
			id: 'CVE-2026-0001',
			aliases: ['GHSA-aaaa-bbbb-cccc'],
			severity: 'moderate',
			intervals: [{ introduced: '16.0.0', fixed: '16.5.2' }],
			unreviewed: true
		});
	});

	it('다른 패키지의 공지와 철회된 공지는 넣지 않는다', () => {
		expect(rangesOf(['eslint-config-next', '< 16.0.0'])).toBeUndefined();
		const withdrawn = advisory([['next', '< 16.0.0']], { withdrawn_at: '2026-12-02T00:00:00Z' });
		expect(fromGithubAdvisory(withdrawn, 'next', npmScheme)).toBeUndefined();
	});

	it('공지가 제품 이름으로 부르면 설정에 적은 이름만 받는다', () => {
		const docker = advisory([
			['Docker Engine', ' < 29.10.1', '29.10.1'],
			['github.com/moby/moby/v2/daemon', '<= 2.0.0-beta.31']
		]);
		const name = 'github.com/docker/docker';
		expect(fromGithubAdvisory(docker, name, npmScheme)).toBeUndefined();
		expect(fromGithubAdvisory(docker, name, npmScheme, ['Docker Engine'])?.intervals).toEqual([
			{ fixed: '29.10.1' }
		]);
	});

	it('한 칸에 쉼표로 적은 이름과 끝의 /를 읽는다', () => {
		expect(rangesOf(['next, create-next-app', '< 16.0.0'])).toEqual([{ fixed: '16.0.0' }]);
		expect(rangesOf(['next/', '< 16.0.0'])).toEqual([{ fixed: '16.0.0' }]);
	});

	it('위쪽을 열어 둔 범위는 고친 버전 칸을 상한으로 읽는다', () => {
		expect(rangesOf(['next', '>=1.13.0', '>=1.20.0'])).toEqual([
			{ introduced: '1.13.0', fixed: '1.20.0' }
		]);
	});

	it('고친 버전이 없다고 적은 범위는 위쪽을 열어 둔다', () => {
		expect(rangesOf(['next', '>=1.16.0', ''])).toEqual([{ introduced: '1.16.0' }]);
	});

	it('고친 버전 칸을 버전 하나로 읽지 못하면 넣지 않는다', () => {
		expect(rangesOf(['next', '>= 16.0.0', '16.3.?'])).toBeUndefined();
		expect(rangesOf(['next', '>= 14, >= 15', '14.2.35, 15.0.7'])).toBeUndefined();
	});

	it('한 칸에 적은 여러 구간을 나눠 읽는다', () => {
		expect(rangesOf(['next', '>=13.0.0 < 15.5.15, >= 16.0.0, < 16.2.3', '15.5.15, 16.2.3'])).toEqual([
			{ introduced: '13.0.0', fixed: '15.5.15' },
			{ introduced: '16.0.0', fixed: '16.2.3' }
		]);
	});

	it('비교 기호 없이 나열한 것은 낱개 버전이다', () => {
		expect(rangesOf(['next', '19.0.0, 19.0.1'])).toEqual([
			{ introduced: '19.0.0', lastAffected: '19.0.0' },
			{ introduced: '19.0.1', lastAffected: '19.0.1' }
		]);
	});
});

describe('springRanges', () => {
	const spring: SpringAdvisory = {
		id: 'CVE-2026-0002',
		project: 'Spring Boot',
		severity: 'HIGH',
		published: '2026-12-01',
		artifacts: ['g:web', 'g:core'],
		versions: [
			{ introduced: '4.0.0', 'last-affected': '4.0.6' },
			{ 'last-affected': '3.5.14', artifacts: ['g:core'] }
		]
	};

	it('공지의 모듈에 든 패키지만, 범위에 모듈이 따로 있으면 그 모듈만 본다', () => {
		expect(springRanges(spring, 'g:web', npmScheme)).toEqual([
			{ introduced: '4.0.0', lastAffected: '4.0.6' }
		]);
		expect(springRanges(spring, 'g:core', npmScheme)).toHaveLength(2);
		expect(springRanges(spring, 'g:other', npmScheme)).toEqual([]);
	});

	it('누구나 받는 수정 버전만 고친 버전으로 적는다', () => {
		const versions = [
			{
				introduced: '4.0.0',
				'last-affected': '4.0.6',
				fixes: [
					{ version: '4.0.6.1', availability: 'enterprise' },
					{ version: '4.0.7', availability: 'oss' }
				]
			},
			{
				introduced: '3.4.0',
				'last-affected': '3.4.16',
				fixes: [{ version: '3.4.17', availability: 'enterprise' }]
			}
		];
		expect(springRanges({ ...spring, versions }, 'g:web', npmScheme)).toEqual([
			{ introduced: '4.0.0', fixed: '4.0.7' },
			{ introduced: '3.4.0', lastAffected: '3.4.16' }
		]);
	});
});
