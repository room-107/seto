import { describe, expect, it } from 'vitest';
import type { PackageData, VersionEntry, Vulnerability } from '#lib/data/types.ts';
import {
	compareVersions,
	groupStats,
	targetAfterChange,
	verdictOf,
	type ReadyComparison
} from './compare.ts';

const vulnerability = (id: string, more: Partial<Vulnerability> = {}): Vulnerability => ({
	id,
	sourceId: id,
	aliases: [],
	title: id,
	severity: 'high',
	published: '2026-01-01',
	intervals: [],
	links: [],
	...more
});

const entry = (version: string, vulns: number[], more: Partial<VersionEntry> = {}): VersionEntry => ({
	version,
	released: '2026-01-01',
	line: version.split('.')[0],
	vulns,
	...more
});

/** 최신순. 3.x는 모두 걸리고, 2.2가 1.x와 2.x의 권장 버전이다. 1.x는 지원이 끝났다. */
const data: PackageData = {
	ecosystem: 'db',
	slug: 'sample',
	name: 'Sample',
	vulnerabilities: [
		vulnerability('CVE-0'),
		vulnerability('CVE-1', { unreviewed: true }),
		vulnerability('CVE-2'),
		vulnerability('CVE-3')
	],
	versions: [
		entry('3.0', [3], { related: { extra: [], late: [0] } }),
		entry('2.2', [], { related: { extra: [], late: [] } }),
		entry('2.2-rc1', [2], { prerelease: true, safe: '2.2' }),
		entry('2.1', [2], { safe: '2.2', related: { extra: [1], late: [] } }),
		entry('2.0', [0, 1, 2], { safe: '2.2', related: { extra: [0, 1], early: [0] } }),
		entry('1.1', [], { eol: true, saferLine: '2.2' }),
		entry('1.0', [0], { eol: '2025-01-01', saferLine: '2.2' })
	],
	related: [
		{
			name: 'extra',
			latestCount: 0,
			lockstep: true,
			vulnerabilities: [vulnerability('CVE-8'), vulnerability('CVE-9')]
		},
		{ name: 'early', latestCount: 0, lockstep: true, vulnerabilities: [vulnerability('CVE-7')] },
		{ name: 'late', latestCount: 0, lockstep: true, vulnerabilities: [vulnerability('CVE-6')] },
		{ name: 'separate', latestCount: 1, vulnerabilities: [vulnerability('CVE-5')] }
	]
};

const ids = (list: Vulnerability[]) => list.map(({ id }) => id);

function ready(from: string, to: string): ReadyComparison {
	const result = compareVersions(data, { from, to });
	if (result.kind !== 'ready') throw new Error(`견주지 못함: ${result.kind}`);
	return result;
}

describe('compareVersions', () => {
	it('해결되는 것, 남는 것, 옮길 버전에만 있는 것을 나눈다', () => {
		const { base } = ready('2.0', '2.1');
		expect(ids(base.fixed)).toEqual(['CVE-0', 'CVE-1']);
		expect(ids(base.remaining)).toEqual(['CVE-2']);
		expect(ids(base.added)).toEqual([]);
		expect(ids(ready('2.1', '3.0').base.added)).toEqual(['CVE-3']);
	});

	it('옮길 버전이 비어 있으면 권장 버전을 쓴다. 지원이 끝난 버전에서는 위 계열이다', () => {
		expect(compareVersions(data, { from: '2.0', to: '' })).toMatchObject({ kind: 'ready', to: '2.2' });
		expect(compareVersions(data, { from: '1.1', to: '' })).toMatchObject({ kind: 'ready', to: '2.2' });
	});

	it('권장 버전이 없으면 대신 고르지 않고 비워 둔다', () => {
		expect(compareVersions(data, { from: '3.0', to: '' })).toMatchObject({ kind: 'incomplete', to: '' });
		expect(compareVersions(data, { from: '', to: '' })).toMatchObject({ kind: 'incomplete' });
		expect(compareVersions(data, { from: '', to: '2.2' })).toMatchObject({ kind: 'incomplete' });
	});

	it('목록에 없는 버전은 권장 버전으로 바꾸지 않고 그대로 알린다', () => {
		expect(compareVersions(data, { from: '2.0', to: '9.9' })).toMatchObject({
			kind: 'unknown',
			unknown: ['9.9']
		});
		expect(compareVersions(data, { from: '9.9', to: '9.9' })).toMatchObject({ unknown: ['9.9'] });
		expect(compareVersions(data, { from: '9.9', to: '' })).toMatchObject({ unknown: ['9.9'] });
	});

	it('같은 버전이면 견주지 않는다', () => {
		expect(compareVersions(data, { from: '2.0', to: '2.0' }).kind).toBe('same');
	});

	it('낮은 버전으로 옮기는 것을 알아본다. 프리릴리스는 정식 버전보다 낮다', () => {
		expect(ready('2.2', '2.0').downgrade).toBe(true);
		expect(ready('2.0', '2.2').downgrade).toBe(false);
		expect(ready('2.2-rc1', '2.2').downgrade).toBe(false);
	});

	it('선택 모듈은 따로 견주고, 한쪽에만 배포된 모듈은 해결된 것으로 세지 않는다', () => {
		const { base, optional } = ready('2.0', '2.1');
		expect(ids(optional?.groups.fixed ?? [])).toEqual(['CVE-8']);
		expect(ids(optional?.groups.remaining ?? [])).toEqual(['CVE-9']);
		expect(optional?.packages.get('CVE-9')).toEqual(['extra']);
		expect(optional?.incomparable).toEqual(['early', 'late']);
		expect(optional?.totals).toEqual({ current: 3, target: 1 });
		expect(ids(Object.values(base).flat())).not.toContain('CVE-8');
	});

	it('두 버전 모두 선택 모듈이 없으면 선택 모듈을 두지 않는다', () => {
		expect(ready('1.0', '1.1').optional).toBeUndefined();
	});
});

describe('targetAfterChange', () => {
	it('권장 버전이던 값은 따라 바꾸고 직접 고른 값은 그대로 둔다', () => {
		expect(targetAfterChange(data, { from: '', to: '' }, '2.0')).toBe('2.2');
		expect(targetAfterChange(data, { from: '2.0', to: '2.2' }, '3.0')).toBe('');
		expect(targetAfterChange(data, { from: '2.0', to: '2.1' }, '1.0')).toBe('2.1');
	});
});

describe('verdictOf', () => {
	it.each([
		['2.0', '2.2', 'fixed'],
		['2.0', '3.0', 'mixed'],
		['2.2', '3.0', 'worse'],
		['2.1', '2.2-rc1', 'unchanged']
	])('%s에서 %s로 옮기면 %s', (from, to, expected) => {
		expect(verdictOf(ready(from, to))).toBe(expected);
	});

	it('옮길 버전의 지원이 끝났으면 해결됐다고 하지 않는다', () => {
		expect(verdictOf(ready('2.0', '1.1'))).toBe('targetUnassessed');
		expect(verdictOf(ready('1.0', '1.1'))).toBe('targetUnassessed');
	});

	it('지금 버전의 지원이 끝나 걸린 것이 없으면 취약점이 없다고 하지 않는다', () => {
		expect(verdictOf(ready('1.1', '2.2'))).toBe('currentUnassessed');
		expect(verdictOf(ready('1.1', '3.0'))).toBe('currentUnassessed');
		expect(verdictOf(ready('1.0', '2.2'))).toBe('fixed');
	});
});

describe('groupStats', () => {
	it('심각도별 건수와 미분류, 실제 공격에 쓰인 건수를 센다', () => {
		const stats = groupStats([
			vulnerability('A', { severity: 'critical', kev: { added: '2026-01-01', ransomware: false } }),
			vulnerability('B', { severity: 'unknown' }),
			vulnerability('C')
		]);
		expect(stats).toEqual({
			counts: { critical: 1, high: 1, moderate: 0, low: 0 },
			total: 3,
			unknown: 1,
			exploited: 1
		});
	});
});
