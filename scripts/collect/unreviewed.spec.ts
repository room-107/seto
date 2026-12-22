import { describe, expect, it } from 'vitest';
import type { PackageData, Vulnerability } from '#lib/data/types.ts';
import { npmScheme } from '#lib/versions/npm.ts';
import type { CveAffected, CveRecord } from './cve-list.ts';
import { carriedIds, toUnreviewed } from './unreviewed.ts';

const query = { ecosystem: 'npm' as const, name: 'axios', scheme: npmScheme, epss: new Map() };

function record(affected: CveAffected[], references: string[] = []): CveRecord {
	return {
		cveMetadata: {
			cveId: 'CVE-2026-139876',
			state: 'PUBLISHED',
			datePublished: '2026-11-30T16:20:45.179Z',
			dateUpdated: '2026-12-01T21:34:55.095Z'
		},
		containers: {
			cna: {
				title: 'Axios 1.7.6 before 1.21.0 Denial of Service',
				descriptions: [{ lang: 'en', value: 'Axios 1.7.6 before 1.21.0 crashes Node.js processes.' }],
				affected,
				metrics: [
					{ cvssV4_0: { version: '4.0', baseScore: 8.2, baseSeverity: 'HIGH', vectorString: 'CVSS:4.0/AV:N' } }
				],
				references: references.map((url) => ({ url })),
				problemTypes: [{ descriptions: [{ cweId: 'CWE-1321' }] }]
			}
		}
	};
}

const axios: CveAffected = {
	vendor: 'axios',
	product: 'axios',
	packageURL: 'pkg:npm/axios',
	versions: [{ version: '1.7.6', lessThan: '1.21.0', versionType: 'semver', status: 'affected' }]
};

describe('toUnreviewed', () => {
	it('기록이 이 패키지를 가리키면 기록의 범위를 그대로 옮기고 검토 전이라고 표시한다', () => {
		const built = toUnreviewed(
			'CVE-2026-139876',
			record([axios], ['https://github.com/axios/axios/security/advisories/GHSA-6746-99mh-37fc']),
			query,
			new Set()
		);
		expect(built).toMatchObject({
			id: 'CVE-2026-139876',
			sourceId: 'CVE-2026-139876',
			aliases: ['GHSA-6746-99mh-37fc'],
			severity: 'high',
			cvss: { score: 8.2, version: '4.0' },
			published: '2026-11-30',
			intervals: [{ introduced: '1.7.6', fixed: '1.21.0' }],
			weaknesses: [{ id: 'CWE-1321' }],
			unreviewed: true
		});
		expect(built?.links.map((link) => link.kind)).toEqual(['cve', 'nvd']);
	});

	it('제품 이름만 같고 패키지 주소가 없는 기록은 쓰지 않는다', () => {
		const { packageURL: _, ...byName } = axios;
		expect(toUnreviewed('CVE-2026-139876', record([byName]), query, new Set())).toBeUndefined();
	});

	it('다른 패키지의 항목은 범위에 넣지 않는다', () => {
		const other: CveAffected = {
			packageURL: 'pkg:npm/axios-retry',
			versions: [{ version: '0', lessThan: '9.0.0', status: 'affected' }]
		};
		expect(
			toUnreviewed('CVE-2026-139876', record([other, axios]), query, new Set())?.intervals
		).toEqual([{ introduced: '1.7.6', fixed: '1.21.0' }]);
	});

	it('출처가 같은 공지 번호로 이미 등록했으면 넣지 않는다', () => {
		const known = new Set(['GHSA-6746-99mh-37fc']);
		const built = toUnreviewed(
			'CVE-2026-139876',
			record([axios], ['https://github.com/axios/axios/security/advisories/GHSA-6746-99MH-37FC']),
			query,
			known
		);
		expect(built).toBeUndefined();
	});

	it('공개되지 않았거나 없는 기록은 쓰지 않는다', () => {
		const rejected = record([axios]);
		rejected.cveMetadata.state = 'REJECTED';
		expect(toUnreviewed('CVE-2026-139876', rejected, query, new Set())).toBeUndefined();
		expect(toUnreviewed('CVE-2026-139876', undefined, query, new Set())).toBeUndefined();
	});

	it('범위를 일부만 읽을 수 있으면 넣지 않는다', () => {
		const vague: CveAffected = {
			...axios,
			versions: [...(axios.versions ?? []), { version: 'some older builds', status: 'affected' }]
		};
		expect(toUnreviewed('CVE-2026-139876', record([vague]), query, new Set())).toBeUndefined();
	});

	it('같은 범위를 커밋으로 적은 항목은 건너뛰고 버전으로 적은 항목을 쓴다', () => {
		const commits: CveAffected = {
			packageURL: 'pkg:npm/axios',
			versions: [
				{
					version: '02e1e115435888485f2e28b414d267e39e799e07',
					lessThan: '6046fe9d7f353b49fe995361c071ec2eea8f7ef6',
					versionType: 'git',
					status: 'affected'
				}
			]
		};
		expect(
			toUnreviewed('CVE-2026-139876', record([axios, commits]), query, new Set())?.intervals
		).toEqual([{ introduced: '1.7.6', fixed: '1.21.0' }]);
		// 커밋으로만 적혀 있으면 어느 버전인지 알 수 없다.
		expect(toUnreviewed('CVE-2026-139876', record([commits]), query, new Set())).toBeUndefined();
	});
});

describe('carriedIds', () => {
	const vulnerability = (id: string, extra: Partial<Vulnerability> = {}): Vulnerability => ({
		id,
		sourceId: id,
		aliases: [],
		title: id,
		severity: 'unknown',
		published: '2026-12-01',
		intervals: [],
		links: [],
		...extra
	});
	const previous: PackageData = {
		ecosystem: 'npm',
		slug: 'nuxt',
		name: 'nuxt',
		versions: [],
		vulnerabilities: [
			vulnerability('CVE-1', { unreviewed: true }),
			vulnerability('CVE-2'),
			vulnerability('CVE-3', { unreviewed: true, package: '@nuxt/nitro-server' })
		],
		related: [
			{
				name: '@nuxt/vite-builder',
				latestCount: 0,
				vulnerabilities: [vulnerability('CVE-4', { unreviewed: true }), vulnerability('CVE-5')]
			}
		]
	};

	it('지난 결과에서 그 패키지에 보충했던 번호만 준다', () => {
		expect(carriedIds(previous, 'nuxt', 'nuxt')).toEqual(['CVE-1']);
		expect(carriedIds(previous, '@nuxt/nitro-server', 'nuxt')).toEqual(['CVE-3']);
		expect(carriedIds(previous, '@nuxt/vite-builder', 'nuxt')).toEqual(['CVE-4']);
	});

	it('지난 결과가 없으면 없다', () => {
		expect(carriedIds(undefined, 'nuxt', 'nuxt')).toEqual([]);
	});
});
