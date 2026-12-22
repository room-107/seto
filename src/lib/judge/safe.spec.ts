import { describe, expect, it } from 'vitest';
import { npmScheme } from '#lib/versions/npm.ts';
import { findSaferVersions, type SafeInput } from './safe.ts';

function row(version: string, affected: boolean): SafeInput {
	return {
		version,
		affected,
		line: npmScheme.line(version),
		prerelease: npmScheme.isPrerelease(version)
	};
}

describe('findSaferVersions', () => {
	const rows = [
		row('14.1.0', true),
		row('14.2.35', true),
		row('15.0.0', true),
		row('15.5.28', true),
		row('15.5.29', false),
		row('15.5.31', false),
		row('16.0.0', true),
		row('16.4.0-canary.63', true),
		row('16.4.4', true),
		row('16.4.5', false),
		row('16.5.0-canary.1', false),
		row('16.5.3', false)
	];
	const safer = findSaferVersions(rows, npmScheme);

	it('같은 계열에서 가장 낮은 상위 안전 버전을 고른다', () => {
		expect(safer.get('15.0.0')).toEqual({ safe: '15.5.29' });
		expect(safer.get('16.4.4')).toEqual({ safe: '16.4.5' });
	});

	it('프리릴리스도 정식 버전으로 안내한다', () => {
		expect(safer.get('16.4.0-canary.63')).toEqual({ safe: '16.4.5' });
	});

	it('같은 계열에 없으면 위 계열의 가장 낮은 안전 버전을 적는다', () => {
		expect(safer.get('14.2.35')).toEqual({ saferLine: '15.5.29' });
	});

	it('취약점이 없는 버전에는 안내가 없다', () => {
		expect(safer.has('15.5.29')).toBe(false);
	});

	it('어느 계열에도 없으면 비워 둔다', () => {
		const none = findSaferVersions([row('1.0.0', true), row('2.0.0', true)], npmScheme);
		expect(none.get('1.0.0')).toEqual({});
	});

	it('입력 순서와 무관하다', () => {
		expect(findSaferVersions(rows.toReversed(), npmScheme)).toEqual(safer);
	});
});
