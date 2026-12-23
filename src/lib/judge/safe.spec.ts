import { describe, expect, it } from 'vitest';
import type { VersionEntry } from '#lib/data/types.ts';
import { mavenScheme } from '#lib/versions/maven.ts';
import { findSaferVersions, withSaferVersions } from './safe.ts';

/** 최신순으로 적는다. 첫 자리가 계열이고, 붙임표가 있으면 프리릴리스다. */
function entry(version: string, affected: boolean, extra: Partial<VersionEntry> = {}): VersionEntry {
	return {
		version,
		released: '2026-01-01',
		line: version.split('.')[0],
		vulns: affected ? [0] : [],
		...(version.includes('-') ? { prerelease: true as const } : {}),
		...extra
	};
}

describe('findSaferVersions', () => {
	const versions = [
		entry('16.6.0-canary.1', false),
		entry('16.5.3', false),
		entry('16.4.5', false),
		entry('16.4.4', true),
		entry('16.4.0-canary.63', true),
		entry('16.0.0', true),
		entry('15.5.31', false),
		entry('15.5.29', false),
		entry('15.0.0', true),
		entry('14.2.35', true)
	];
	const safer = findSaferVersions(versions, '16.5.3');

	it('같은 메이저에서 가장 가까운 것이 아니라 가장 새로운 정식 버전을 고른다', () => {
		expect(safer.get('15.0.0')).toEqual({ safe: '15.5.31' });
		expect(safer.get('16.0.0')).toEqual({ safe: '16.5.3' });
		expect(safer.get('16.4.0-canary.63')).toEqual({ safe: '16.5.3' });
	});

	it('같은 메이저에 없으면 가장 가까운 위 메이저의 가장 새로운 버전을 적는다', () => {
		expect(safer.get('14.2.35')).toEqual({ saferLine: '15.5.31' });
	});

	it('취약점이 없는 버전에는 안내가 없고, 어디에도 없으면 비워 둔다', () => {
		expect(safer.has('15.5.29')).toBe(false);
		const none = findSaferVersions([entry('2.0.0', true), entry('1.0.0', true)], '2.0.0');
		expect(none.get('1.0.0')).toEqual({});
	});

	it('지금보다 낮은 버전은 권하지 않는다', () => {
		const found = findSaferVersions([entry('3.2.0', true), entry('3.1.0', false)], '3.2.0');
		expect(found.get('3.2.0')).toEqual({});
	});

	it('지원이 끝난 계열은 취약점이 없어도 권하지 않고, 그 계열의 버전에는 위 계열을 권한다', () => {
		const line = (name: string, eol?: true) => ({ line: name, ...(eol ? { eol } : {}) });
		const found = findSaferVersions(
			[
				entry('8.5.2', false, line('8.5')),
				entry('8.4.9', false, line('8.4')),
				entry('8.4.1', true, line('8.4')),
				entry('8.1.34', false, line('8.1', true)),
				entry('8.1.0', true, line('8.1', true))
			],
			'8.5.2'
		);
		expect(found.get('8.4.1')).toEqual({ safe: '8.4.9' });
		expect(found.get('8.1.0')).toEqual({ saferLine: '8.4.9' });
		expect(found.get('8.1.34')).toEqual({ saferLine: '8.4.9' });
	});

	it('배포자가 거둬들인 버전과, 저장소가 최신으로 올리지 않은 더 높은 번호는 권하지 않는다', () => {
		const found = findSaferVersions(
			[
				entry('1000.0.0', false),
				entry('2.4.0', false),
				entry('2.3.1', false, { withdrawn: true }),
				entry('2.3.0', false),
				entry('2.1.0', true)
			],
			'2.3.0'
		);
		expect(found.get('2.1.0')).toEqual({ safe: '2.3.0' });
	});

	it('선택 모듈에도 취약점이 없는 버전을 먼저 고르고, 없으면 가장 새로운 것을 고른다', () => {
		const modules = (count: number) => ({ related: { extra: Array.from({ length: count }, (_, i) => i) } });
		const versions = [
			entry('4.3.0', false, modules(1)),
			entry('4.2.0', false, modules(0)),
			entry('4.1.0', true, modules(2)),
			entry('3.9.0', false, modules(1)),
			entry('3.8.0', false, modules(4)),
			entry('3.7.0', true)
		];
		const found = findSaferVersions(versions, '4.3.0');
		expect(found.get('4.1.0')).toEqual({ safe: '4.2.0' });
		expect(found.get('3.7.0')).toEqual({ safe: '3.9.0' });
	});

	it('위 메이저로 넘어갈 때도 선택 모듈까지 깨끗한 버전이 있는 메이저를 먼저 고른다', () => {
		const modules = (count: number) => ({ related: { extra: Array.from({ length: count }, (_, i) => i) } });
		const versions = [
			entry('5.0.0', false, modules(0)),
			entry('4.0.0', false, modules(0)),
			entry('3.0.0', false, modules(2)),
			entry('2.0.0', true)
		];
		expect(findSaferVersions(versions, '5.0.0').get('2.0.0')).toEqual({ saferLine: '4.0.0' });
		expect(findSaferVersions(versions.slice(2), '3.0.0').get('2.0.0')).toEqual({ saferLine: '3.0.0' });
	});

	it('실행 환경마다 따로 나오는 버전은 같은 환경용을 권하고, 없을 때만 다른 것을 권한다', () => {
		const versions = [
			entry('13.6.3.jre11', false),
			entry('13.6.3.jre8', false),
			entry('13.2.0.jre11', true),
			entry('13.2.0.jre8', true),
			entry('12.1.0.jre7', true)
		];
		const found = findSaferVersions(versions, '13.6.3.jre11', mavenScheme);
		expect(found.get('13.2.0.jre11')).toEqual({ safe: '13.6.3.jre11' });
		expect(found.get('13.2.0.jre8')).toEqual({ safe: '13.6.3.jre8' });
		expect(found.get('12.1.0.jre7')).toEqual({ saferLine: '13.6.3.jre11' });
	});

	it('같은 번호의 다른 환경용에 취약점이 있으면 권하지 않는다', () => {
		const versions = [
			entry('12.10.2.jre11', false),
			entry('12.10.0.jre11', true),
			entry('12.10.0.jre8', false),
			entry('12.8.1.jre8', true)
		];
		const found = findSaferVersions(versions, '12.10.2.jre11', mavenScheme);
		expect(found.get('12.8.1.jre8')).toEqual({ safe: '12.10.2.jre11' });
	});
});

describe('withSaferVersions', () => {
	it('전에 적힌 권장 버전을 지우고 다시 적으며, 여러 번 해도 같다', () => {
		const old = [
			entry('2.2.0', false, { saferLine: '9.9.9' }),
			entry('2.1.0', false),
			entry('2.0.0', true, { safe: '2.1.0', related: { extra: [0] } })
		];
		const once = withSaferVersions(old, '2.2.0');
		expect(once.map(({ safe, saferLine }) => safe ?? saferLine)).toEqual([undefined, undefined, '2.2.0']);
		expect(once[2].related).toEqual({ extra: [0] });
		expect(withSaferVersions(once, '2.2.0')).toEqual(once);
	});
});
