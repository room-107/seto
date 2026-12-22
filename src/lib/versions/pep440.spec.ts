import { describe, expect, it } from 'vitest';
import { pep440Scheme } from './pep440.ts';

const sorted = (versions: string[]) => versions.toSorted(pep440Scheme.compare);

describe('pep440Scheme', () => {
	it('PEP 440 예시의 순서를 따른다', () => {
		const ordered = [
			'1.0.dev456',
			'1.0a1',
			'1.0a2.dev456',
			'1.0a12',
			'1.0b1.dev456',
			'1.0b2',
			'1.0rc1.dev456',
			'1.0rc1',
			'1.0',
			'1.0.post456.dev34',
			'1.0.post456',
			'1.1.dev1'
		];
		expect(sorted(ordered.toReversed())).toEqual(ordered);
	});

	it('뒤의 0은 있으나 없으나 같다', () => {
		expect(pep440Scheme.compare('5.2', '5.2.0')).toBe(0);
		expect(pep440Scheme.compare('5.2.17', '5.2')).toBeGreaterThan(0);
	});

	it('숫자로 비교한다', () => {
		expect(pep440Scheme.compare('10.2.0', '9.5.0')).toBeGreaterThan(0);
		expect(pep440Scheme.compare('2.31.0', '2.4.3')).toBeGreaterThan(0);
	});

	it('에포크가 앞선다', () => {
		expect(pep440Scheme.compare('1!1.0', '2026.1')).toBeGreaterThan(0);
	});

	it('표기가 달라도 같은 단계로 읽는다', () => {
		expect(pep440Scheme.compare('1.0-rc.1', '1.0rc1')).toBe(0);
		expect(pep440Scheme.compare('1.0c1', '1.0rc1')).toBe(0);
		expect(pep440Scheme.compare('1.0-1', '1.0.post1')).toBe(0);
	});

	it('프리릴리스를 가려낸다', () => {
		expect(pep440Scheme.isPrerelease('6.1a1')).toBe(true);
		expect(pep440Scheme.isPrerelease('6.1.dev0')).toBe(true);
		expect(pep440Scheme.isPrerelease('6.1.4')).toBe(false);
		expect(pep440Scheme.isPrerelease('1.0.post1')).toBe(false);
	});

	it('해석할 수 없는 버전은 버린다', () => {
		expect(pep440Scheme.normalize('not-a-version')).toBeUndefined();
		expect(pep440Scheme.normalize('1.0')).toBe('1.0');
	});

	it('계열은 첫 번호다', () => {
		expect(pep440Scheme.line('5.2.17')).toBe('5');
	});
});
