import { describe, expect, it } from 'vitest';
import { npmScheme } from './npm.ts';

describe('npmScheme', () => {
	it('자릿수가 빠진 버전을 채운다', () => {
		expect(npmScheme.normalize('13.0')).toBe('13.0.0');
		expect(npmScheme.normalize('13')).toBe('13.0.0');
		expect(npmScheme.normalize('14.2.35')).toBe('14.2.35');
	});

	it('해석할 수 없는 버전은 버린다', () => {
		expect(npmScheme.normalize('latest')).toBeUndefined();
	});

	it('프리릴리스는 같은 번호의 정식 버전보다 낮다', () => {
		expect(npmScheme.compare('16.4.0-canary.63', '16.4.0')).toBeLessThan(0);
		expect(npmScheme.compare('16.4.0-canary.63', '16.4.0-canary.7')).toBeGreaterThan(0);
		expect(npmScheme.isPrerelease('16.4.0-canary.63')).toBe(true);
		expect(npmScheme.isPrerelease('16.4.0')).toBe(false);
	});

	it('계열은 메이저 번호다', () => {
		expect(npmScheme.line('14.2.35')).toBe('14');
	});
});
