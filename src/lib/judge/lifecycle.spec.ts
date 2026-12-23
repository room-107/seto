import { describe, expect, it } from 'vitest';
import { endedOn, supportedOn } from './lifecycle.ts';

const lifecycle = { '8.4': '2028-12-31', '8.1': '2025-12-31', '5.6': true, '8.5': false };

describe('endedOn', () => {
	it('지원 종료일이 지났으면 그 날짜를 준다', () => {
		expect(endedOn('8.1', lifecycle, '2026-12-22')).toBe('2025-12-31');
		expect(endedOn('8.1', lifecycle, '2025-12-31')).toBe('2025-12-31');
	});

	it('종료일이 아직 오지 않았거나 지원 중이면 undefined다', () => {
		expect(endedOn('8.4', lifecycle, '2026-12-22')).toBeUndefined();
		expect(endedOn('8.5', lifecycle, '2026-12-22')).toBeUndefined();
	});

	it('날짜 없이 끝났다고만 적힌 계열은 true다', () => {
		expect(endedOn('5.6', lifecycle, '2026-12-22')).toBe(true);
	});

	it('목록에 없는 계열은 판단하지 않는다', () => {
		expect(endedOn('9.0', lifecycle, '2026-12-22')).toBeUndefined();
	});
});

describe('supportedOn', () => {
	it('그날까지 지원이 끝나지 않은 계열만 준다', () => {
		expect(supportedOn(lifecycle, '2026-12-22')).toEqual(['8.4', '8.5']);
		expect(supportedOn(lifecycle, '2025-06-01')).toEqual(['8.4', '8.1', '8.5']);
	});
});
