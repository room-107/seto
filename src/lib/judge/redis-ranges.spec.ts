import { describe, expect, it } from 'vitest';
import { dottedScheme } from '#lib/versions/dotted.ts';
import { inInterval } from './affected.ts';
import { redisRanges } from './redis-ranges.ts';

const scheme = dottedScheme();

describe('redisRanges', () => {
	it('최신 계열의 상한 하나보다 NVD의 계열별 수정 버전을 우선한다', () => {
		const intervals = redisRanges(
			[{ fixed: '8.6.3' }],
			[{ introduced: '8.4.0', fixed: '8.4.3' }, { introduced: '8.6.0', fixed: '8.6.3' }]
		);
		const affected = (version: string) => intervals.some((range) => inInterval(version, range, scheme));
		expect(affected('8.4.2')).toBe(true);
		expect(affected('8.4.3')).toBe(false);
	});

	it('제조사가 여러 구간을 명시하면 NVD에서 빠진 계열도 포함한다', () => {
		const intervals = redisRanges(
			[
				{ introduced: '7.0.0', fixed: '7.2.6' },
				{ introduced: '7.3.0', fixed: '7.4.1' }
			],
			[{ introduced: '7.0.0', fixed: '7.2.6' }]
		);
		expect(intervals.some((range) => inInterval('7.4.0', range, scheme))).toBe(true);
		expect(intervals.some((range) => inInterval('7.4.1', range, scheme))).toBe(false);
	});

	it('NVD가 범위를 적지 않으면 제조사 기록을 쓴다', () => {
		expect(redisRanges([{ fixed: '8.6.3' }], [])).toEqual([{ fixed: '8.6.3' }]);
	});
});
