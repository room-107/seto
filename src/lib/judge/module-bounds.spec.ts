import { describe, expect, it } from 'vitest';
import {
	covers,
	incompatibleOnly,
	releaseRanges,
	restrict,
	strandedIn,
	type Bounds
} from './module-bounds.ts';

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

describe('+incompatible로만 올라온 버전', () => {
	it('같은 번호가 /vN 경로에 없는 것만 고른다', () => {
		expect(
			incompatibleOnly(
				['v2.1.0', 'v3.0.0+incompatible', 'v3.1.0+incompatible', 'v4.0.4+incompatible'],
				['v3.2.0', 'v4.0.4']
			)
		).toEqual(['v3.0.0+incompatible', 'v3.1.0+incompatible']);
	});

	it('기본 경로의 범위가 잘려 나간 메이저에서도 그 버전에는 해당한다 (archiver)', () => {
		const bounds: Bounds = { exclude: [['3.0.0', '4.0.0']] };
		const range = [{ introduced: '3.0.0', fixed: '3.3.2' }];
		expect(restrict(range[0], bounds)).toEqual([]);
		expect(strandedIn(range, bounds, ['2.1.0', '3.1.0', '3.4.0'])).toEqual(['3.1.0']);
	});
});


describe('releaseRanges', () => {
	it('끝이 없는 범위와 커밋 버전으로 적은 범위를 버린다', () => {
		expect(
			releaseRanges([
				{},
				{ introduced: '5.0.0-beta1' },
				{ fixed: '1.9.2-0.20260513165311-fb7336fc36c1' },
				{ introduced: '0.0.0-20210414170620-dadccdda06e6', fixed: '7.0.0' },
				{ introduced: '12.0.0', before: '12.2.9' },
				{ fixed: '7.1.0-beta1' }
			])
		).toEqual([{ introduced: '12.0.0', before: '12.2.9' }, { fixed: '7.1.0-beta1' }]);
	});
});
