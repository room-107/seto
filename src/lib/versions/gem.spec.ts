import { describe, expect, it } from 'vitest';
import { gemScheme } from './gem.ts';

describe('gemScheme', () => {
	it('자리마다 숫자로 비교하고 네 자리도 받는다', () => {
		expect(gemScheme.compare('3.0.9.1', '3.0.9')).toBeGreaterThan(0);
		expect(gemScheme.compare('2.2.8.1', '2.2.10')).toBeLessThan(0);
		expect(gemScheme.compare('3.1', '3.1.0')).toBe(0);
	});

	it('글자가 든 버전은 같은 번호의 정식 버전보다 낮다', () => {
		expect(gemScheme.compare('8.1.0.beta1', '8.1.0')).toBeLessThan(0);
		expect(gemScheme.compare('8.1.0.beta1', '8.0.5.2')).toBeGreaterThan(0);
		expect(gemScheme.compare('1.0.pre', '1.0')).toBeLessThan(0);
	});

	it('프리릴리스끼리는 단계 이름과 번호 순이다', () => {
		expect(
			['7.0.0.rc2', '7.0.0.alpha2', '7.0.0', '7.0.0.beta1', '7.0.0.rc1'].toSorted(gemScheme.compare)
		).toEqual(['7.0.0.alpha2', '7.0.0.beta1', '7.0.0.rc1', '7.0.0.rc2', '7.0.0']);
	});

	it('프리릴리스를 가려낸다', () => {
		expect(gemScheme.isPrerelease('8.1.0.beta1')).toBe(true);
		expect(gemScheme.isPrerelease('3.0.9.1')).toBe(false);
	});

	it('계열은 첫 번호다', () => {
		expect(gemScheme.line('3.2.9')).toBe('3');
	});
});
