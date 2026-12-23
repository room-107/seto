import { describe, expect, it } from 'vitest';
import type { Interval, Vulnerability } from '#lib/data/types.ts';
import { releaseScheme } from '#lib/versions/release.ts';
import { targets } from '../../../seto.config.ts';
import { isAffected } from './affected.ts';
import { applyConfirmedFixes, isConfirmedFixed } from './confirmed-fix.ts';

const fixes = targets.find(({ slug }) => slug === 'docker')?.github?.confirmedFixes ?? [];

const vulnerability = (id: string, intervals: Interval[], widened?: Interval[]): Vulnerability => ({
	id,
	sourceId: id,
	aliases: [],
	title: id,
	severity: 'high',
	published: '2026-11-10',
	intervals,
	links: [],
	...(widened ? { widened } : {})
});
const recorded = vulnerability('CVE-2026-115539', [{ introduced: '23.0.0' }]);
const apply = (...items: Vulnerability[]) => applyConfirmedFixes(items, fixes, releaseScheme);
const affects = ({ intervals }: Vulnerability, version: string) =>
	isAffected(
		releaseScheme.normalize(version) as string,
		{ intervals, exact: [] },
		releaseScheme
	);

describe('applyConfirmedFixes', () => {
	it('Docker CVE-2026-115539는 29.9.3부터 걸리지 않는다', () => {
		const [closed] = apply(recorded).vulnerabilities;
		const hit = ['v23.0.0', 'v28.5.2+incompatible', 'v29.0.0', 'v29.9.2'];
		const clean = ['v20.10.27+incompatible', 'v29.9.3', 'v29.10.0-rc.1', 'v29.10.2'];
		expect(hit.filter((version) => !affects(closed, version))).toEqual([]);
		expect(clean.filter((version) => affects(closed, version))).toEqual([]);
	});

	it('고친 버전의 시험판은 고쳤는지 알 수 없어 걸린 것으로 둔다', () => {
		expect(affects(apply(recorded).vulnerabilities[0], 'v29.9.3-rc.1')).toBe(true);
	});

	it('근거로 쓴 릴리스 노트를 참고 링크에 넣는다', () => {
		expect(apply(recorded).vulnerabilities[0].references).toEqual([
			{ kind: 'release', url: fixes[0].source }
		]);
	});

	it('설정에 적지 않은 번호는 범위가 열려 있어도 그대로 둔다', () => {
		const other = vulnerability('CVE-2026-1', [{ introduced: '23.0.0' }]);
		expect(apply(recorded, other).vulnerabilities[1]).toBe(other);
	});

	it('제조사 공지로 넓힌 범위도 같이 닫는다', () => {
		const open = [{ introduced: '23.0.0' }];
		const [closed] = apply(vulnerability('CVE-2026-115539', open, open)).vulnerabilities;
		expect(closed.widened).toEqual(closed.intervals);
	});

	it('출처가 끝을 적었거나 번호가 없으면 범위를 두고 쓰이지 않은 예외로 알린다', () => {
		const bounded = vulnerability('CVE-2026-115539', [{ introduced: '23.0.0', fixed: '29.10.3' }]);
		expect(apply(bounded)).toEqual({ vulnerabilities: [bounded], unused: fixes });
		expect(apply().unused).toEqual(fixes);
		expect(apply(recorded).unused).toEqual([]);
	});
});

describe('isConfirmedFixed', () => {
	const confirmed = (version: string, item = recorded) =>
		isConfirmedFixed(version, item, fixes, releaseScheme);

	it('그 번호의 고친 버전 이상만 대조에서 뺀다', () => {
		expect(confirmed('v29.10.2')).toBe(true);
		expect(confirmed('v29.9.3')).toBe(true);
		expect(confirmed('v29.9.2')).toBe(false);
		expect(confirmed('v29.10.2', vulnerability('CVE-2026-1', []))).toBe(false);
	});
});
