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
});
