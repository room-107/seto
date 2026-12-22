import { describe, expect, it } from 'vitest';
import { SEVERITY_LEVELS, compareSeverity, highestSeverity } from '#lib/severity.ts';

describe('severity', () => {
	it('가장 심각한 단계부터 나열한다', () => {
		expect(SEVERITY_LEVELS).toEqual(['critical', 'high', 'moderate', 'low', 'unknown', 'none']);
		expect([...SEVERITY_LEVELS].sort((a, b) => compareSeverity(b, a))).toEqual(SEVERITY_LEVELS);
	});

	it('점수가 없는 취약점은 Low보다 낮고 취약점 없음보다 높다', () => {
		expect(compareSeverity('unknown', 'low')).toBeLessThan(0);
		expect(compareSeverity('unknown', 'none')).toBeGreaterThan(0);
	});

	it('여러 취약점 중 가장 높은 단계를 고른다', () => {
		expect(highestSeverity(['low', 'critical', 'moderate'])).toBe('critical');
		expect(highestSeverity(['unknown'])).toBe('unknown');
	});

	it('취약점이 없으면 없음이다', () => {
		expect(highestSeverity([])).toBe('none');
	});
});
