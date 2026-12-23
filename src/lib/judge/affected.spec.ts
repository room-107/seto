import { describe, expect, it } from 'vitest';
import { npmScheme } from '#lib/versions/npm.ts';
import { pep440Scheme } from '#lib/versions/pep440.ts';
import { isAffected, mergeSpecs, toAffectedSpec } from './affected.ts';
import type { OsvAffected } from './osv.ts';

function spec(affected: OsvAffected) {
	return toAffectedSpec(affected, npmScheme);
}

function affects(affected: OsvAffected, version: string) {
	return isAffected(version, spec(affected), npmScheme);
}

describe('toAffectedSpec', () => {
	it('introduced와 fixed 사이만 영향받는다', () => {
		const affected: OsvAffected = {
			ranges: [{ type: 'SEMVER', events: [{ introduced: '12.3.5' }, { fixed: '12.3.6' }] }]
		};
		expect(affects(affected, '12.3.5')).toBe(true);
		expect(affects(affected, '12.3.4')).toBe(false);
		expect(affects(affected, '12.3.6')).toBe(false);
	});

	it('introduced가 0이면 처음부터다', () => {
		const affected: OsvAffected = {
			ranges: [{ type: 'SEMVER', events: [{ introduced: '0' }, { fixed: '1.2.0' }] }]
		};
		expect(spec(affected).intervals).toEqual([{ fixed: '1.2.0' }]);
		expect(affects(affected, '0.0.1')).toBe(true);
	});

	it('last_affected는 그 버전까지 포함한다', () => {
		const affected: OsvAffected = {
			ranges: [{ type: 'SEMVER', events: [{ introduced: '2.0.0' }, { last_affected: '2.4.1' }] }]
		};
		expect(affects(affected, '2.4.1')).toBe(true);
		expect(affects(affected, '2.4.2')).toBe(false);
	});

	it('한 범위에 여러 구간이 있으면 구간마다 판정한다', () => {
		const affected: OsvAffected = {
			ranges: [
				{
					type: 'SEMVER',
					events: [
						{ introduced: '13.0.0' },
						{ fixed: '13.5.1' },
						{ introduced: '14.0.0' },
						{ fixed: '14.1.1' }
					]
				}
			]
		};
		expect(affects(affected, '13.5.0')).toBe(true);
		expect(affects(affected, '13.5.1')).toBe(false);
		expect(affects(affected, '14.1.0')).toBe(true);
	});

	it('이벤트 순서가 섞여 있어도 같은 결과다', () => {
		const affected: OsvAffected = {
			ranges: [{ type: 'SEMVER', events: [{ fixed: '1.2.0' }, { introduced: '1.0.0' }] }]
		};
		expect(spec(affected).intervals).toEqual([{ introduced: '1.0.0', fixed: '1.2.0' }]);
	});

	it('자릿수가 빠진 버전을 채워서 비교한다', () => {
		const affected: OsvAffected = {
			ranges: [{ type: 'ECOSYSTEM', events: [{ introduced: '13.0' }, { fixed: '13.4.20' }] }]
		};
		expect(spec(affected).intervals).toEqual([{ introduced: '13.0.0', fixed: '13.4.20' }]);
		expect(affects(affected, '13.0.0')).toBe(true);
	});

	it('프리릴리스는 같은 번호의 정식 버전 아래로 본다', () => {
		const affected: OsvAffected = {
			ranges: [{ type: 'SEMVER', events: [{ introduced: '15.0.0' }, { fixed: '15.2.3' }] }]
		};
		expect(affects(affected, '15.2.3-canary.5')).toBe(true);
		expect(affects(affected, '15.0.0-canary.1')).toBe(false);
	});

	it('상한이 없는 범위에는 last_known_affected_version_range를 상한으로 쓴다', () => {
		const affected: OsvAffected = {
			ranges: [{ type: 'ECOSYSTEM', events: [{ introduced: '3.0.0' }] }],
			database_specific: { last_known_affected_version_range: '<= 3.15.4' }
		};
		expect(spec(affected).intervals).toEqual([{ introduced: '3.0.0', lastAffected: '3.15.4' }]);
		expect(affects(affected, '3.15.4')).toBe(true);
		expect(affects(affected, '4.7.1')).toBe(false);
	});

	it('상한이 미만으로 적혀 있으면 그 버전은 뺀다', () => {
		const affected: OsvAffected = {
			ranges: [{ type: 'ECOSYSTEM', events: [{ introduced: '0' }] }],
			database_specific: { last_known_affected_version_range: '< 4.0.0' }
		};
		expect(spec(affected).intervals).toEqual([{ before: '4.0.0' }]);
		expect(affects(affected, '4.0.0')).toBe(false);
	});

	it('상한이 어디에도 없으면 끝까지 영향받는다', () => {
		const affected: OsvAffected = {
			ranges: [{ type: 'SEMVER', events: [{ introduced: '1.0.0' }] }]
		};
		expect(affects(affected, '99.0.0')).toBe(true);
	});

	it('범위 없이 낱개로 적힌 버전도 영향받는다', () => {
		expect(affects({ versions: ['1.2.3'] }, '1.2.3')).toBe(true);
		expect(affects({ versions: ['1.2.3'] }, '1.2.4')).toBe(false);
	});

	it('읽을 수 없는 경계가 든 범위는 통째로 버린다', () => {
		const affected: OsvAffected = {
			ranges: [
				{ type: 'ECOSYSTEM', events: [{ introduced: '0' }, { last_affected: '2.5.0-NA' }] },
				{ type: 'ECOSYSTEM', events: [{ introduced: '1.0.0' }, { fixed: '1.2.0' }] }
			]
		};
		// PyPI 버전 규칙(PEP 440)으로는 2.5.0-NA를 읽을 수 없다.
		const pypi = toAffectedSpec(affected, pep440Scheme);
		expect(pypi.intervals).toEqual([{ introduced: '1.0.0', fixed: '1.2.0' }]);
		expect(isAffected('2.0.0', pypi, pep440Scheme)).toBe(false);
	});

	it('GIT 범위는 버전으로 판정하지 않는다', () => {
		const affected: OsvAffected = {
			ranges: [{ type: 'GIT', events: [{ introduced: '0' }, { fixed: 'abc123' }] }]
		};
		expect(spec(affected).intervals).toEqual([]);
	});
});

describe('mergeSpecs', () => {
	it('여러 항목의 범위를 합치고 같은 범위는 한 번만 남긴다', () => {
		const a = spec({
			ranges: [{ type: 'SEMVER', events: [{ introduced: '1.0.0' }, { fixed: '1.2.0' }] }]
		});
		const b = spec({
			ranges: [{ type: 'SEMVER', events: [{ introduced: '2.0.0' }, { fixed: '2.1.0' }] }],
			versions: ['0.9.0']
		});
		expect(mergeSpecs([a, b, a])).toEqual({
			intervals: [
				{ introduced: '1.0.0', fixed: '1.2.0' },
				{ introduced: '2.0.0', fixed: '2.1.0' }
			],
			exact: ['0.9.0']
		});
	});
});

describe('isAffected', () => {
	it('나열된 버전은 표기가 달라도 같은 버전이면 해당한다 (certifi)', () => {
		const listed = { intervals: [], exact: ['2020.04.05.2'] };
		expect(isAffected('2020.4.5.2', listed, pep440Scheme)).toBe(true);
		expect(isAffected('2020.4.5.1', listed, pep440Scheme)).toBe(false);
	});
});
