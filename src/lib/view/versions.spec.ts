import { describe, expect, it } from 'vitest';
import type { PackageData, Vulnerability } from '#lib/data/types.ts';
import {
	filterByStatus,
	filterRows,
	hasEol,
	isIdSearch,
	lineUnit,
	listLines,
	sortRows,
	sortVulnerabilities,
	toRows
} from './versions.ts';

function vulnerability(id: string, patch: Partial<Vulnerability> = {}): Vulnerability {
	return {
		id,
		sourceId: `GHSA-${id}`,
		aliases: [`GHSA-${id}`],
		title: id,
		severity: 'moderate',
		published: '2026-01-01',
		intervals: [],
		links: [],
		...patch
	};
}

const data: PackageData = {
	ecosystem: 'npm',
	slug: 'demo',
	name: 'demo',
	related: [],
	vulnerabilities: [
		vulnerability('CVE-2026-1', {
			severity: 'critical',
			cvss: { score: 9.5, version: '4.0' },
			epss: { probability: 0.4, percentile: 0.9 }
		}),
		vulnerability('CVE-2026-2', { severity: 'low', cvss: { score: 2.1, version: '3.1' } }),
		vulnerability('GHSA-xxxx', { severity: 'unknown', aliases: [] })
	],
	versions: [
		{ version: '2.1.0-beta.1', released: '2026-03-01', prerelease: true, line: '2', vulns: [] },
		{ version: '2.0.0', released: '2026-02-01', line: '2', vulns: [] },
		{ version: '1.5.0', released: '2026-04-01', line: '1', vulns: [1, 2] },
		{ version: '1.0.0', released: '2025-01-01', line: '1', vulns: [0, 1] }
	]
};
const rows = toRows(data);
const versions = (list: typeof rows) => list.map((row) => row.entry.version);
const noFilter = { q: '', major: '', pre: false, eol: true };

/** 0 계열이 지원 종료된 경우. 0.9.0은 걸린 취약점이 없고 종료일을 모른다. */
const withEol: PackageData = {
	...data,
	versions: [
		...data.versions,
		{ version: '0.9.0', released: '2024-06-01', line: '0', vulns: [], eol: true },
		{ version: '0.8.0', released: '2024-01-01', line: '0', vulns: [1], eol: '2024-12-31' }
	]
};
const eolRows = toRows(withEol);

describe('toRows', () => {
	it('버전에 걸린 취약점의 최고 심각도, 건수, 최고 점수를 계산한다', () => {
		expect(rows[3]).toMatchObject({
			top: 'critical',
			counts: { critical: 1, high: 0, moderate: 0, low: 1 },
			cvss: 9.5,
			epss: 0.4
		});
	});

	it('취약점이 없으면 없음이고 점수가 없다', () => {
		expect(rows[1]).toMatchObject({ top: 'none', cvss: undefined, epss: undefined });
	});

	it('점수가 없는 취약점만 있으면 미분류다', () => {
		const only = toRows({ ...data, versions: [{ ...data.versions[1], vulns: [2] }] });
		expect(only[0]).toMatchObject({ top: 'unknown', cvss: undefined });
	});
});

describe('filterRows', () => {
	it('기본은 정식 버전만이다', () => {
		expect(versions(filterRows(rows, data, noFilter))).toEqual(['2.0.0', '1.5.0', '1.0.0']);
	});

	it('프리릴리스를 켜면 함께 보인다', () => {
		expect(filterRows(rows, data, { ...noFilter, pre: true })).toHaveLength(4);
	});

	it('메이저로 거른다', () => {
		expect(versions(filterRows(rows, data, { ...noFilter, major: '1' }))).toEqual([
			'1.5.0',
			'1.0.0'
		]);
	});

	it('버전으로 찾는다. 앞의 v는 무시한다', () => {
		expect(versions(filterRows(rows, data, { ...noFilter, q: 'v1.5' }))).toEqual(['1.5.0']);
	});

	it('취약점 번호로 찾으면 그 취약점에 걸린 버전이 나온다', () => {
		expect(versions(filterRows(rows, data, { ...noFilter, q: 'cve-2026-1' }))).toEqual(['1.0.0']);
		expect(versions(filterRows(rows, data, { ...noFilter, q: 'GHSA-xxxx' }))).toEqual(['1.5.0']);
	});

	it('선택 모듈에만 걸리는 번호도 찾되 기본 구성의 판정에는 합치지 않는다', () => {
		const withModule: PackageData = {
			...data,
			related: [
				{ name: 'plugin', latestCount: 1, lockstep: true, vulnerabilities: [vulnerability('CVE-2026-3')] }
			],
			versions: data.versions.map((entry) =>
				entry.version === '2.0.0' ? { ...entry, related: { plugin: [0] } } : entry
			)
		};
		const found = filterRows(toRows(withModule), withModule, { ...noFilter, q: 'CVE-2026-3' });
		expect(versions(found)).toEqual(['2.0.0']);
		expect(versions(filterByStatus(found, 'clean'))).toEqual(['2.0.0']);
		expect(filterByStatus(found, 'affected')).toEqual([]);
	});

	it('지원 종료 버전은 기본으로 보이고, 끄면 취약점이 있든 없든 빠진다', () => {
		expect(versions(filterRows(eolRows, withEol, noFilter))).toEqual([
			'2.0.0',
			'1.5.0',
			'1.0.0',
			'0.9.0',
			'0.8.0'
		]);
		expect(versions(filterRows(eolRows, withEol, { ...noFilter, eol: false }))).toEqual([
			'2.0.0',
			'1.5.0',
			'1.0.0'
		]);
	});
});

describe('filterByStatus', () => {
	it('취약점이 있는 버전만, 또는 없는 버전만 남긴다', () => {
		expect(versions(filterByStatus(rows, 'affected'))).toEqual(['1.5.0', '1.0.0']);
		expect(versions(filterByStatus(rows, 'clean'))).toEqual(['2.1.0-beta.1', '2.0.0']);
		expect(filterByStatus(rows, undefined)).toBe(rows);
	});

	it('지원 종료 버전은 취약점이 없어도 없음에 넣지 않는다', () => {
		expect(versions(filterByStatus(eolRows, 'clean'))).toEqual(['2.1.0-beta.1', '2.0.0']);
		expect(versions(filterByStatus(eolRows, 'affected'))).toEqual(['1.5.0', '1.0.0', '0.8.0']);
	});
});

describe('hasEol', () => {
	it('지원 종료 버전이 하나라도 있으면 참이다', () => {
		expect(hasEol(data)).toBe(false);
		expect(hasEol(withEol)).toBe(true);
	});
});

describe('isIdSearch', () => {
	it('번호 모양과 버전 모양을 가른다', () => {
		expect(isIdSearch('CVE-2025')).toBe(true);
		expect(isIdSearch('ghsa-f3mh')).toBe(true);
		expect(isIdSearch('2025-29927')).toBe(true);
		expect(isIdSearch('14.2')).toBe(false);
	});
});

describe('sortRows', () => {
	const stable = filterRows(rows, data, noFilter);

	it('기준이 없으면 최신순 그대로다', () => {
		expect(sortRows(stable, undefined)).toBe(stable);
	});

	it('버전은 출시일이 아니라 버전 순서로 정렬한다', () => {
		expect(versions(sortRows(stable, { key: 'version', direction: 'ascending' }))).toEqual([
			'1.0.0',
			'1.5.0',
			'2.0.0'
		]);
		expect(versions(sortRows(stable, { key: 'released', direction: 'descending' }))[0]).toBe(
			'1.5.0'
		);
	});

	it('심각도가 같으면 건수가 많은 쪽이 위다', () => {
		expect(versions(sortRows(stable, { key: 'severity', direction: 'descending' }))).toEqual([
			'1.0.0',
			'1.5.0',
			'2.0.0'
		]);
	});

	it('점수가 없는 버전은 내림차순에서 맨 아래다', () => {
		expect(versions(sortRows(stable, { key: 'cvss', direction: 'descending' })).at(-1)).toBe(
			'2.0.0'
		);
	});
});

describe('lineUnit', () => {
	it('두 자리로 적힌 계열은 메이저라고 부르지 않는다', () => {
		expect(['16', '8.4', '1.27', '26'].map(lineUnit)).toEqual(['major', 'line', 'line', 'major']);
	});
});

describe('listLines', () => {
	it('계열을 최신순으로 한 번씩 적는다', () => {
		expect(listLines(data)).toEqual(['2', '1']);
	});
});

describe('sortVulnerabilities', () => {
	const ids = (list: Vulnerability[]) => list.map((item) => item.id);

	it('기준이 없으면 심각한 것부터다', () => {
		expect(ids(sortVulnerabilities(data.vulnerabilities, undefined, ''))).toEqual([
			'CVE-2026-1',
			'CVE-2026-2',
			'GHSA-xxxx'
		]);
	});

	it('번호로 검색 중이면 맞는 것이 맨 위다', () => {
		expect(ids(sortVulnerabilities(data.vulnerabilities, undefined, 'CVE-2026-2'))[0]).toBe(
			'CVE-2026-2'
		);
	});

	it('점수 기준을 고르면 높은 것부터, 점수 없는 것은 아래다', () => {
		expect(ids(sortVulnerabilities(data.vulnerabilities, 'epss', ''))).toEqual([
			'CVE-2026-1',
			'CVE-2026-2',
			'GHSA-xxxx'
		]);
	});
});
