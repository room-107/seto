import { describe, expect, it } from 'vitest';
import { mavenScheme } from './maven.ts';

const sorted = (versions: string[]) => versions.toSorted(mavenScheme.compare);

describe('mavenScheme', () => {
	it('숫자 토막은 숫자로 비교한다', () => {
		expect(sorted(['5.3.39', '5.3.4', '5.10.0', '5.3'])).toEqual([
			'5.3',
			'5.3.4',
			'5.3.39',
			'5.10.0'
		]);
	});

	it('RELEASE, Final, GA는 붙지 않은 것과 같다', () => {
		expect(mavenScheme.compare('5.2.20.RELEASE', '5.2.20')).toBe(0);
		expect(mavenScheme.compare('4.1.108.Final', '4.1.108')).toBe(0);
		expect(mavenScheme.compare('5.3.0', '5.3')).toBe(0);
	});

	it('알파, 베타, 마일스톤, RC, 정식 순이다', () => {
		expect(
			sorted(['4.1.0', '4.1.0.CR1', '4.1.0.Beta1', '4.1.0.Alpha8', '4.1.0-M2', '4.1.0-SNAPSHOT'])
		).toEqual([
			'4.1.0.Alpha8',
			'4.1.0.Beta1',
			'4.1.0-M2',
			'4.1.0.CR1',
			'4.1.0-SNAPSHOT',
			'4.1.0'
		]);
	});

	it('같은 단계 안에서는 번호 순이다', () => {
		expect(mavenScheme.compare('10.1.0-M17', '10.1.0-M2')).toBeGreaterThan(0);
		expect(mavenScheme.compare('2.0-beta9', '2.0-rc1')).toBeLessThan(0);
	});

	it('프리릴리스는 다음 패치보다 낮고 앞 패치보다 높다', () => {
		expect(mavenScheme.compare('9.0.0.M1', '9.0.1')).toBeLessThan(0);
		expect(mavenScheme.compare('9.0.0.M1', '8.5.100')).toBeGreaterThan(0);
	});

	it('네 자리 버전도 비교한다', () => {
		expect(mavenScheme.compare('2.9.10.8', '2.9.10')).toBeGreaterThan(0);
		expect(mavenScheme.compare('2.13.4.2', '2.13.5')).toBeLessThan(0);
	});

	it('프리릴리스를 가려낸다', () => {
		for (const version of ['11.0.0-M1', '2.17.0-rc1', '4.1.0.Beta1', '2.9.0.pr1', '6.0.0-SNAPSHOT']) {
			expect(mavenScheme.isPrerelease(version), version).toBe(true);
		}
		for (const version of ['5.2.20.RELEASE', '4.1.108.Final', '2.9.10.8', '11.0.8']) {
			expect(mavenScheme.isPrerelease(version), version).toBe(false);
		}
	});

	it('계열은 첫 번호다', () => {
		expect(mavenScheme.line('5.2.20.RELEASE')).toBe('5');
	});

	it('숫자로 시작하지 않으면 버린다', () => {
		expect(mavenScheme.normalize('maven-metadata.xml')).toBeUndefined();
	});
});
