import { describe, expect, it } from 'vitest';
import { nugetScheme } from './nuget.ts';

const sorted = (versions: string[]) => versions.toSorted(nugetScheme.compare);

describe('nugetScheme', () => {
	it('네 자리까지 숫자로 비교한다', () => {
		expect(sorted(['4.3.10', '4.3.2', '4.3.2.1', '13.0.1'])).toEqual([
			'4.3.2',
			'4.3.2.1',
			'4.3.10',
			'13.0.1'
		]);
	});

	it('빠진 자리와 0인 네 번째 자리를 채워 같게 본다', () => {
		expect(nugetScheme.normalize('4.3')).toBe('4.3.0');
		expect(nugetScheme.normalize('4.3.0.0')).toBe('4.3.0');
		expect(nugetScheme.normalize('4.3.0.1')).toBe('4.3.0.1');
	});

	it('프리릴리스는 정식보다 낮고 대소문자를 가리지 않는다', () => {
		expect(sorted(['8.0.0', '8.0.0-RC.2', '8.0.0-preview.7', '8.0.0-rc.10'])).toEqual([
			'8.0.0-preview.7',
			'8.0.0-RC.2',
			'8.0.0-rc.10',
			'8.0.0'
		]);
		expect(nugetScheme.isPrerelease('12.0.1-beta2')).toBe(true);
		expect(nugetScheme.isPrerelease('13.0.3')).toBe(false);
	});

	it('계열은 첫 번호다', () => {
		expect(nugetScheme.line('13.0.3')).toBe('13');
	});
});
