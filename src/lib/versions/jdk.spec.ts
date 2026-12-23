import { describe, expect, it } from 'vitest';
import { dottedScheme } from './dotted.ts';
import { compareWithoutBuild, jdkScheme } from './jdk.ts';

describe('jdkScheme', () => {
	it('버전 이름에서 계열을 읽는다', () => {
		expect(jdkScheme.line('8u514-b01')).toBe('8');
		expect(jdkScheme.line('17.0.21.1+2')).toBe('17');
		expect(jdkScheme.line('25+36')).toBe('25');
	});

	it('8과 9 이후의 표기를 한 순서로 세운다', () => {
		const ordered = [
			'8u202-b08',
			'8u302-b08',
			'8u302-b08.1',
			'8u1000-b01',
			'9+181',
			'11.0.9+11',
			'11.0.9+11.1',
			'11.0.9.1+1',
			'11.0.10+9',
			'17+35',
			'17.0.21+9',
			'17.0.21.1+2',
			'27.0.1.0.2+1',
			'27.0.1.1+4'
		];
		expect(ordered.toReversed().sort(jdkScheme.compare)).toEqual(ordered);
	});

	it('OpenJDK 버전이 아닌 표기는 읽지 않는다', () => {
		expect(jdkScheme.normalize('8u511b33-perf')).toBeUndefined();
		expect(jdkScheme.normalize('8u431-perf')).toBeUndefined();
		expect(jdkScheme.normalize('')).toBeUndefined();
	});

	it('점 숫자 버전은 다른 데이터베이스·서버와 똑같이 다룬다', () => {
		const dotted = dottedScheme();
		for (const [a, b] of [['8.0.40', '8.0.9'], ['17.2', '17.2.0'], ['1.27.4', '1.28']]) {
			expect(Math.sign(jdkScheme.compare(a, b))).toBe(Math.sign(dotted.compare(a, b)));
		}
		expect(jdkScheme.normalize('v3.12.1')).toBe(dotted.normalize('v3.12.1'));
	});
});

describe('compareWithoutBuild', () => {
	it('빌드가 달라도 같은 버전이다', () => {
		expect(compareWithoutBuild('17.0.21+9', '17.0.21')).toBe(0);
		expect(compareWithoutBuild('8u512-b09', '8u512')).toBe(0);
		expect(compareWithoutBuild('17.0.21.1+2', '17.0.21.0.3')).toBeGreaterThan(0);
	});
});
