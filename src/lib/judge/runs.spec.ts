import { describe, expect, it } from 'vitest';
import { toLineIntervals } from './runs.ts';

const row = (version: string, affected: boolean) => ({
	version,
	line: version.split('.')[0],
	affected
});

describe('toLineIntervals', () => {
	it('계열마다 고친 버전에서 범위를 끝낸다', () => {
		const versions = [
			row('22.0.0', true),
			row('22.1.0', true),
			row('22.2.0', false),
			row('24.0.0', true),
			row('24.1.0', false)
		];
		expect(toLineIntervals(versions)).toEqual([
			{ introduced: '22.0.0', fixed: '22.2.0' },
			{ introduced: '24.0.0', fixed: '24.1.0' }
		]);
	});

	it('계열 중간에서 생긴 문제는 그 버전부터다', () => {
		expect(toLineIntervals([row('8.4.0', false), row('8.5.0', true), row('8.6.0', false)])).toEqual([
			{ introduced: '8.5.0', fixed: '8.6.0' }
		]);
	});

	it('고치지 않은 계열에서 다음 계열로 이어지면 한 범위로 잇는다 (Ruby)', () => {
		const versions = [
			row('2.7.0', true),
			row('2.7.8', true),
			row('3.0.0', true),
			row('3.0.6', true),
			row('3.0.7', false)
		];
		expect(toLineIntervals(versions)).toEqual([{ introduced: '2.7.0', fixed: '3.0.7' }]);
	});

	it('고친 버전 없이 끝난 계열은 다음 계열 앞까지다', () => {
		expect(toLineIntervals([row('5.0.0', true), row('5.1.0', true), row('6.0.0', false)])).toEqual([
			{ introduced: '5.0.0', before: '6.0.0' }
		]);
	});

	it('마지막 계열이 고쳐지지 않았으면 끝이 없다', () => {
		expect(toLineIntervals([row('25.0.0', false), row('26.0.0', true)])).toEqual([
			{ introduced: '26.0.0' }
		]);
	});

	it('영향받는 버전이 없으면 범위도 없다', () => {
		expect(toLineIntervals([row('22.0.0', false)])).toEqual([]);
	});
});
