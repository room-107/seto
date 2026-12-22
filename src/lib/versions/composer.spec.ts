import { describe, expect, it } from 'vitest';
import { composerScheme } from './composer.ts';

describe('composerScheme', () => {
	it('앞의 v를 떼고 비교한다', () => {
		expect(composerScheme.normalize('v13.48.0')).toBe('13.48.0');
		expect(composerScheme.compare('13.48.0', '13.5.0')).toBeGreaterThan(0);
	});

	it('안정도 표기는 대소문자와 상관없이 알파, 베타, RC, 정식 순이다', () => {
		expect(
			['4.0.0', '4.0.0-RC1', '4.0.0-BETA2', '4.0.0-beta10', '4.0.0-alpha1'].toSorted(
				composerScheme.compare
			)
		).toEqual(['4.0.0-alpha1', '4.0.0-BETA2', '4.0.0-beta10', '4.0.0-RC1', '4.0.0']);
		expect(composerScheme.isPrerelease('4.0.0-BETA2')).toBe(true);
	});
});
