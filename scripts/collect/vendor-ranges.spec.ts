import { describe, expect, it } from 'vitest';
import type { Interval, Vulnerability } from '#lib/data/types.ts';
import { npmScheme } from '#lib/versions/npm.ts';
import type { GithubAdvisory } from './github-advisories.ts';
import { foldSupplements, githubBeyond, widen } from './vendor-ranges.ts';

const beyond = (range: string, patched: string, intervals: Interval[]) =>
	githubBeyond(
		{
			vulnerabilities: [
				{ package: { name: 'axios' }, vulnerable_version_range: range, patched_versions: patched }
			]
		} as GithubAdvisory,
		'axios',
		intervals,
		npmScheme
	);

describe('githubBeyond', () => {
	it('출처의 수정 버전보다 늦게 고쳤다고 적은 만큼 더한다', () => {
		expect(
			beyond('>= 13.0.0, < 13.29.0', '>=13.29.0', [{ introduced: '13.0.0', fixed: '13.27.0' }])
		).toEqual([{ introduced: '13.0.0', fixed: '13.29.0' }]);
	});

	it('고친 버전이 없다고 적었으면 위쪽을 연다', () => {
		expect(beyond('>=1.16.0', '', [{ introduced: '1.16.0', lastAffected: '1.22.0' }])).toEqual([
			{ introduced: '1.16.0' }
		]);
	});

	it('출처의 수정 버전을 공지도 적었으면 출처를 따른다', () => {
		expect(
			beyond('>=15.0.0 <15.6.0', '15.0.8, 15.5.10', [{ introduced: '15.0.0', fixed: '15.0.8' }])
		).toEqual([]);
	});

	it('위쪽을 열어 두고 고친 버전만 적었거나 글로 적은 범위로는 넓히지 않는다', () => {
		const known = [{ introduced: '1.0.0', fixed: '1.2.0' }];
		expect(beyond('>=1.0.0', '1.3.0', known)).toEqual([]);
		expect(beyond('>1.0.0 and <1.3.0', '', known)).toEqual([]);
	});
});

describe('widen', () => {
	const vulnerability = { intervals: [{ introduced: '6.4.0', fixed: '6.4.10' }] } as Vulnerability;
	const vendor = [{ introduced: '6.4.0', lastAffected: '6.4.10' }];

	it('배포된 버전의 판정이 바뀌면 더하고, 덮인 출처의 범위는 뺀다', () => {
		const known = { introduced: '6.3.0', fixed: '6.3.5' };
		const several = { intervals: [known, ...vulnerability.intervals] } as Vulnerability;
		expect(widen(several, vendor, ['6.4.9', '6.4.10'], npmScheme)).toEqual({
			intervals: [known, ...vendor],
			widened: vendor
		});
	});

	it('바뀌는 버전이 없으면 그대로 둔다', () => {
		expect(widen(vulnerability, vendor, ['6.4.9', '6.4.11'], npmScheme)).toBe(vulnerability);
	});
});

describe('foldSupplements', () => {
	const make = (id: string, intervals: Interval[], unreviewed?: true) =>
		({ id, sourceId: id, aliases: [], intervals, unreviewed }) as unknown as Vulnerability;
	const published = ['5.1.8', '5.4.7', '6.2.10'];
	const core = make('CVE-1', [{ introduced: '6.2.0', fixed: '6.2.11' }]);
	const beans = make(
		'CVE-1',
		[{ introduced: '5.1.0', lastAffected: '5.2.25' }, { lastAffected: '4.3.30' }],
		true
	);

	it('출처가 다른 패키지에서 아는 번호는 시작이 적힌 범위만 그 기록에 더한다', () => {
		const [own, family] = foldSupplements([[core], [beans]], published, npmScheme, true);
		const added = [{ introduced: '5.1.0', lastAffected: '5.2.25' }];
		expect(own).toMatchObject([{ intervals: [...core.intervals, ...added], widened: added }]);
		expect(family).toEqual([]);
	});

	it('범위를 정확히 적지 않는 제조사면 출처의 범위를 그대로 둔다', () => {
		expect(foldSupplements([[core], [beans]], published, npmScheme, false)).toEqual([[core], []]);
	});

	it('출처가 어디에서도 모르는 번호는 그대로 보충한다', () => {
		const other = make('CVE-2', [{ fixed: '6.0.0' }], true);
		expect(foldSupplements([[core], [other]], published, npmScheme, true)).toEqual([
			[core],
			[other]
		]);
	});
});
