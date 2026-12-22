import { describe, expect, it } from 'vitest';
import { isLockstep } from './lockstep.ts';

const main = new Set(['19.0.0', '19.0.1', '19.1.0', '19.2.0']);

describe('isLockstep', () => {
	it('관련 패키지 번호가 거의 다 본체에도 있으면 함께 배포된다', () => {
		expect(isLockstep(['19.0.0', '19.0.1', '19.1.0', '19.2.0'], main)).toBe(true);
	});

	it('우연히 몇 개만 겹치면 따로 배포된다', () => {
		expect(isLockstep(['1.0.0', '2.0.0', '19.0.0', '5.0.0'], main)).toBe(false);
	});

	it('정식 버전이 없으면 따로 배포된 것으로 본다', () => {
		expect(isLockstep([], main)).toBe(false);
	});
});
