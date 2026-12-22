import { describe, expect, it } from 'vitest';
import { dottedScheme } from './dotted.ts';

const scheme = dottedScheme();

describe('dottedScheme', () => {
	it('자리마다 숫자로 비교하고 빠진 자리는 0으로 본다', () => {
		expect(scheme.compare('8.0.40', '8.0.9')).toBeGreaterThan(0);
		expect(scheme.compare('17', '17.0')).toBe(0);
		expect(scheme.compare('9.6.24', '10.0')).toBeLessThan(0);
	});

	it('숫자와 점이 아닌 표기는 버린다', () => {
		expect(scheme.normalize('v1.27.4')).toBe('1.27.4');
		expect(scheme.normalize('R32 P2')).toBeUndefined();
		expect(scheme.normalize('n/a')).toBeUndefined();
	});

	it('계열은 기본이 앞의 두 자리이고 제품마다 바꿀 수 있다', () => {
		expect(scheme.line('8.0.40')).toBe('8.0');
		expect(scheme.line('17')).toBe('17.0');
		const postgres = dottedScheme(([major, minor = 0]) =>
			major >= 10 ? String(major) : `${major}.${minor}`
		);
		expect(postgres.line('17.2')).toBe('17');
		expect(postgres.line('9.6.24')).toBe('9.6');
	});
});

describe('dottedScheme: 시험판 표시', () => {
	it('기본은 시험판 표시가 붙은 버전을 읽지 않는다', () => {
		expect(dottedScheme().normalize('3.14.0a1')).toBeUndefined();
	});

	it('stripPrerelease를 켜면 숫자 부분만 읽는다 (Python)', () => {
		const scheme = dottedScheme(undefined, { stripPrerelease: true });
		expect(scheme.normalize('3.14.0a1')).toBe('3.14.0');
		expect(scheme.normalize('3.14.5rc1')).toBe('3.14.5');
		expect(scheme.normalize('3.15.0b3')).toBe('3.15.0');
		expect(scheme.normalize('3.13.9')).toBe('3.13.9');
		expect(scheme.normalize('3.x')).toBeUndefined();
	});
});
