import { describe, expect, it } from 'vitest';
import { covers, restrict, type Bounds } from './module-bounds.ts';

const base: Bounds = { exclude: [['2.0.0', '3.0.0']] };
const v4: Bounds = { from: '4.0.0', before: '5.0.0', exclude: [] };

describe('restrict', () => {
	it('/vN 경로의 범위는 그 메이저 안으로 줄인다', () => {
		expect(restrict({ fixed: '5.3.0' }, v4)).toEqual([{ introduced: '4.0.0', before: '5.0.0' }]);
		expect(restrict({ lastAffected: '4.1.3' }, v4)).toEqual([
			{ introduced: '4.0.0', lastAffected: '4.1.3' }
		]);
		expect(restrict({ lastAffected: '3.3.5' }, v4)).toEqual([]);
	});

	it('기본 경로는 따로 있는 메이저만 빼고 나머지를 맡는다(+incompatible 포함)', () => {
		expect(restrict({ introduced: '19.3.0', fixed: '23.0.15' }, base)).toEqual([
			{ introduced: '19.3.0', fixed: '23.0.15' }
		]);
		expect(restrict({ lastAffected: '1.5.5' }, base)).toEqual([{ lastAffected: '1.5.5' }]);
	});

	it('따로 있는 메이저를 가로지르는 범위는 두 조각으로 나눈다', () => {
		expect(restrict({ fixed: '9.0.0' }, base)).toEqual([
			{ before: '2.0.0' },
			{ introduced: '3.0.0', fixed: '9.0.0' }
		]);
	});
});

describe('covers', () => {
	it('경로가 맡는 버전인지 가린다', () => {
		expect(covers('20.10.12', base)).toBe(true);
		expect(covers('2.1.0', base)).toBe(false);
		expect(covers('4.0.4', v4)).toBe(true);
		expect(covers('5.0.0', v4)).toBe(false);
	});
});
