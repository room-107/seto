import { describe, expect, it } from 'vitest';
import { dottedScheme } from '#lib/versions/dotted.ts';
import { supplementBelow } from './supplement.ts';

const scheme = dottedScheme();
const vendor = [
	{ introduced: '8.2.0', fixed: '8.2.35' },
	{ introduced: '8.3.0', fixed: '8.3.36' }
];

describe('supplementBelow', () => {
	it('제조사가 말한 가장 낮은 버전 아래쪽만 채운다 (PHP)', () => {
		expect(supplementBelow(vendor, [{ introduced: '7.3.0', fixed: '8.2.35' }], scheme)).toEqual([
			{ introduced: '7.3.0', before: '8.2.0' }
		]);
	});

	it('제조사 범위보다 위에서 시작하는 분석 범위는 버린다', () => {
		expect(supplementBelow(vendor, [{ introduced: '8.3.0', fixed: '8.3.36' }], scheme)).toEqual([]);
	});

	it('아래쪽에서 끝나는 범위는 그대로 둔다', () => {
		const old = { introduced: '5.4.0', lastAffected: '7.4.33' };
		expect(supplementBelow(vendor, [old], scheme)).toEqual([old]);
	});

	it('시작이 없는 분석 범위는 처음부터 제조사 범위 앞까지다', () => {
		expect(supplementBelow(vendor, [{ fixed: '8.3.36' }], scheme)).toEqual([{ before: '8.2.0' }]);
	});

	it('제조사가 처음부터라고 적었거나 범위가 없으면 채우지 않는다', () => {
		expect(supplementBelow([{ fixed: '8.2.35' }], [{ fixed: '8.2.35' }], scheme)).toEqual([]);
		expect(supplementBelow([], [{ fixed: '8.2.35' }], scheme)).toEqual([]);
	});

	it('공개 당시 지원 중이던 계열은 제조사가 적지 않았으면 채우지 않는다 (PostgreSQL)', () => {
		const major = dottedScheme(([first]) => String(first));
		const analysed = [
			{ introduced: '13.0', fixed: '13.23' },
			{ introduced: '14.0', fixed: '14.24' },
			{ introduced: '17.0', fixed: '17.11' }
		];
		expect(
			supplementBelow([{ introduced: '18', fixed: '18.6' }], analysed, major, ['14', '15', '16', '17', '18'])
		).toEqual([{ introduced: '13.0', fixed: '13.23' }]);
	});

	it('여러 계열에 걸친 분석 범위는 제조사가 평가한 계열 앞에서 끊는다', () => {
		expect(
			supplementBelow(
				[{ introduced: '8.3.0', fixed: '8.3.36' }],
				[{ introduced: '7.3.0', fixed: '8.3.36' }],
				scheme,
				['8.2', '8.3', '8.4']
			)
		).toEqual([{ introduced: '7.3.0', before: '8.2' }]);
	});

	it('지원이 끝난 계열에서 시작하면 전처럼 제조사 범위 앞까지 채운다', () => {
		expect(
			supplementBelow(vendor, [{ introduced: '7.3.0', fixed: '8.2.35' }], scheme, ['8.2', '8.3'])
		).toEqual([{ introduced: '7.3.0', before: '8.2.0' }]);
	});
});
