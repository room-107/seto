import { describe, expect, it } from 'vitest';
import { formatCvss, formatEpss } from '#lib/format.ts';

describe('formatCvss', () => {
	it('소수 첫째 자리까지 적는다', () => {
		expect(formatCvss(10)).toBe('10.0');
		expect(formatCvss(6.9)).toBe('6.9');
	});
});

describe('formatEpss', () => {
	it('확률을 백분율로 적는다', () => {
		expect(formatEpss(0.35539, '0.1% 미만')).toBe('35.5%');
		expect(formatEpss(0.00479, '0.1% 미만')).toBe('0.5%');
	});

	it('0.1%보다 낮으면 0.0%로 보이지 않게 미만으로 적는다', () => {
		expect(formatEpss(0.0004, '0.1% 미만')).toBe('0.1% 미만');
		expect(formatEpss(0, '< 0.1%')).toBe('< 0.1%');
	});
});
