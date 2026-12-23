import { describe, expect, it } from 'vitest';
import { retractedBy } from './go-retract.ts';

describe('retractedBy', () => {
	it('한 줄로 적은 버전과 괄호로 묶은 범위를 모두 읽는다', () => {
		const retracted = retractedBy(`module example.com/m

go 1.24

retract v1.13.0 // 잘못 올렸다. v1.13.1을 쓴다

retract (
	v1.11.8 // Contains minor changes meant for v1.12.1.
	[v1.7.0, v1.7.1] // data race
	// v1.5.0
)
`);
		expect(['v1.13.0', 'v1.11.8', 'v1.7.0', 'v1.7.1'].filter(retracted)).toHaveLength(4);
		expect(['v1.13.1', 'v1.12.1', 'v1.7.2', 'v1.5.0'].filter(retracted)).toEqual([]);
	});

	it('+incompatible 버전의 범위도 읽고, retract가 없으면 거둬들인 것이 없다', () => {
		const retracted = retractedBy('retract [v2.0.0+incompatible, v2.0.7+incompatible]');
		expect(retracted('v2.0.3+incompatible')).toBe(true);
		expect(retracted('v1.14.48')).toBe(false);
		expect(retractedBy('module example.com/m\n')('v1.0.0')).toBe(false);
	});
});
