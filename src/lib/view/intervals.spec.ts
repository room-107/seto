import { describe, expect, it } from 'vitest';
import { MESSAGES } from '#lib/i18n/index.ts';
import { SCHEMES } from '#lib/versions/index.ts';
import { npmScheme } from '#lib/versions/npm.ts';
import { describeRanges } from './intervals.ts';

const text = MESSAGES.ko.range;

describe('describeRanges', () => {
	it('범위를 문장으로 적고 고쳐진 버전을 패치로 적는다', () => {
		const lines = describeRanges(
			{ intervals: [{ introduced: '15.0.0', fixed: '15.5.29' }, { fixed: '1.2.0' }] },
			npmScheme,
			text
		);
		expect(lines).toEqual([
			{ range: '1.2.0 미만', patch: '1.2.0', current: false },
			{ range: '15.0.0 이상 15.5.29 미만', patch: '15.5.29', current: false }
		]);
	});

	it('고쳐지지 않은 범위에는 패치가 없다', () => {
		const lines = describeRanges(
			{
				intervals: [
					{ introduced: '3.0.0', lastAffected: '3.15.4' },
					{ before: '4.0.0' },
					{ introduced: '2.0.0' },
					{}
				]
			},
			npmScheme,
			text
		);
		expect(lines.map((line) => line.range)).toEqual([
			'4.0.0 미만',
			'모든 버전',
			'2.0.0 이상',
			'3.0.0 이상 3.15.4 이하'
		]);
		expect(lines.every((line) => line.patch === undefined)).toBe(true);
	});

	it('보고 있는 버전이 드는 범위를 표시한다', () => {
		const lines = describeRanges(
			{
				intervals: [
					{ introduced: '15.0.0', fixed: '15.5.29' },
					{ introduced: '16.0.0', fixed: '16.4.5' }
				]
			},
			npmScheme,
			text,
			'16.4.4'
		);
		expect(lines.map((line) => line.current)).toEqual([false, true]);
	});

	it('범위에 이미 든 낱개 버전은 다시 적지 않는다', () => {
		const lines = describeRanges(
			{ intervals: [{ introduced: '12.3.5', fixed: '12.3.6' }], exact: ['12.3.5', '9.9.9'] },
			npmScheme,
			text,
			'9.9.9'
		);
		expect(lines.at(-1)).toEqual({ range: '9.9.9', current: true });
		expect(lines).toHaveLength(2);
	});

	it('언어에 맞는 말로 적는다', () => {
		const lines = describeRanges(
			{ intervals: [{ introduced: '15.0.0', fixed: '15.5.29' }, {}] },
			npmScheme,
			MESSAGES.en.range
		);
		expect(lines.map((line) => line.range)).toEqual([
			'All versions',
			'15.0.0 or later, before 15.5.29'
		]);
	});

	it('낮은 버전의 범위부터 적는다', () => {
		const lines = describeRanges(
			{
				intervals: [
					{ introduced: '15.0.0', fixed: '15.2.3' },
					{ introduced: '12.0.0', fixed: '12.3.5' },
					{ fixed: '11.1.4' }
				]
			},
			npmScheme,
			text
		);
		expect(lines.map((line) => line.patch)).toEqual(['11.1.4', '12.3.5', '15.2.3']);
	});

	it('취약점만 고친 Grafana 릴리스를 원래 버전과 구분한다', () => {
		const intervals = [{ introduced: '12.0.0', fixed: '12.0.2+security-01' }];
		const at = (version: string) => describeRanges({ intervals }, SCHEMES.go, text, version)[0].current;
		expect(at('v12.0.2')).toBe(true);
		expect(at('v12.0.2+security-01')).toBe(false);
	});
});
