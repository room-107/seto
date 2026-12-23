import type { Interval, Vulnerability } from '#lib/data/types.ts';
import { inInterval, isAffected } from '#lib/judge/affected.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import type { Target } from '../../seto.config.ts';
import { loadRepositoryAdvisories, type GithubAdvisory } from './github-advisories.ts';
import { loadSpringAdvisories, type SpringAdvisory } from './spring-advisories.ts';
import { advisoryNames, springRanges } from './vendor-supplement.ts';

/**
 * 출처가 아는 취약점이라도 제조사 공지가 더 늦은 버전까지 해당한다고 적은 경우가 있다.
 * 출처의 범위만 따르면 아직 고쳐지지 않은 버전을 안전하다고 권하게 되므로, 제조사의 범위를 더한다.
 * 출처의 범위를 좁히는 데는 쓰지 않는다.
 */

/** 시작을 `>=`로, 끝을 `<`나 `<=`로 분명히 적은 구간만 읽는다. 끝은 없을 수 있다. */
const PLAIN = /^>=\s*v?(\d[\w.+-]*)(?:\s*,?\s*(<=?)\s*v?(\d[\w.+-]*))?$/;

const upperOf = (interval: Interval) => interval.fixed ?? interval.before ?? interval.lastAffected;

/**
 * 저장소 공지가 출처의 마지막 해당 버전보다 위쪽으로 더 말하는 범위.
 * 공지는 옛 계열에 따로 고친 버전을 자주 빠뜨린다. 그래서 아래쪽은 보지 않고, 출처가 적은 수정 버전을
 * 공지도 고친 버전으로 적었으면 출처를 따른다.
 */
export function githubBeyond(
	advisory: GithubAdvisory,
	name: string,
	intervals: Interval[],
	scheme: VersionScheme
): Interval[] {
	const uppers = intervals.map(upperOf);
	if (!uppers.length || uppers.some((upper) => upper === undefined)) return [];
	const highest = (uppers as string[]).sort(scheme.compare).at(-1) as string;
	return (advisory.vulnerabilities ?? [])
		.filter((item) => advisoryNames(item.package?.name).includes(name.toLowerCase()))
		.flatMap((item): Interval[] => {
			const patched = item.patched_versions?.trim() ?? '';
			const range = PLAIN.exec(item.vulnerable_version_range?.trim() ?? '');
			const introduced = range && scheme.normalize(range[1]);
			if (!range || !introduced || scheme.compare(introduced, highest) > 0) return [];
			const acknowledged = (patched.match(/\d[\w.+-]*/g) ?? []).map((text) => scheme.normalize(text));
			if (acknowledged.includes(highest)) return [];
			const [, , operator, end] = range;
			// 위쪽을 열어 두고 고친 버전 칸만 채운 범위는 끝을 확실히 알 수 없다.
			if (!end && patched) return [];
			const upper = end ? scheme.normalize(end) : undefined;
			if (end && !upper) return [];
			const start = intervals.find((interval) => upperOf(interval) === highest)?.introduced;
			return [
				{
					...(start ? { introduced: start } : {}),
					...(upper ? { [operator === '<' ? 'fixed' : 'lastAffected']: upper } : {})
				}
			];
		});
}

/** spring.io 공지는 계열마다 마지막 해당 버전을 적는다. 시작까지 적은 계열은 그대로 믿을 수 있다. */
export const springBeyond = (
	advisory: SpringAdvisory,
	name: string,
	scheme: VersionScheme
): Interval[] => springRanges(advisory, name, scheme).filter(({ introduced }) => introduced);

/** outer가 inner를 모두 덮는지. */
function covers(outer: Interval, inner: Interval, scheme: VersionScheme): boolean {
	const startsFirst =
		outer.introduced === undefined ||
		(inner.introduced !== undefined && scheme.compare(outer.introduced, inner.introduced) <= 0);
	const [end, innerEnd] = [upperOf(outer), upperOf(inner)];
	if (!startsFirst || end === undefined) return startsFirst;
	if (innerEnd === undefined) return false;
	const order = scheme.compare(end, innerEnd);
	return order > 0 || (order === 0 && (!!outer.lastAffected || !inner.lastAffected));
}

/** 더할 범위 가운데 배포된 버전의 판정을 바꾸는 것만 더한다. published는 정규화한 버전이다. */
export function widen(
	vulnerability: Vulnerability,
	beyond: Interval[],
	published: string[],
	scheme: VersionScheme
): Vulnerability {
	const { intervals, exact = [] } = vulnerability;
	const widened = beyond.filter((interval) =>
		published.some(
			(version) =>
				inInterval(version, interval, scheme) && !isAffected(version, { intervals, exact }, scheme)
		)
	);
	return widened.length
		? {
				...vulnerability,
				intervals: [
					...intervals.filter(
						(interval) => !widened.some((added) => covers(added, interval, scheme))
					),
					...widened
				],
				widened: [...(vulnerability.widened ?? []), ...widened]
			}
		: vulnerability;
}

/** 출처의 취약점마다 같은 번호의 제조사 공지를 찾아 더 넓은 범위를 더한다. */
export async function withVendorRanges(
	target: Target,
	name: string,
	scheme: VersionScheme,
	vulnerabilities: Vulnerability[],
	published: string[]
): Promise<Vulnerability[]> {
	const sources = target.vendor ?? [];
	const github = (
		await Promise.all(
			sources.map((source) =>
				source.kind === 'github' ? loadRepositoryAdvisories(source.repository) : []
			)
		)
	)
		.flat()
		.filter((advisory) => !advisory.withdrawn_at);
	const spring = sources.some((source) => source.kind === 'spring')
		? await loadSpringAdvisories()
		: [];
	const stable = published.filter((version) => !scheme.isPrerelease(version));
	return vulnerabilities.map((vulnerability) => {
		const ids = new Set([vulnerability.id, vulnerability.sourceId, ...vulnerability.aliases]);
		const beyond = [
			...github
				.filter(({ ghsa_id, cve_id }) => ids.has(ghsa_id) || ids.has(cve_id ?? ''))
				.flatMap((advisory) => githubBeyond(advisory, name, vulnerability.intervals, scheme)),
			...spring
				.filter(({ id }) => ids.has(id))
				.flatMap((advisory) => springBeyond(advisory, name, scheme))
		];
		const wide = widen(vulnerability, beyond, stable, scheme);
		if (wide.widened) {
			console.log(
				`${name}: ${wide.id}는 제조사 공지의 범위가 더 넓어 더한다 ${JSON.stringify(wide.widened)}`
			);
		}
		return wide;
	});
}

const idsOf = ({ id, sourceId, aliases }: Vulnerability) => [id, sourceId, ...aliases];

/**
 * 본체와 한 줄로 합치는 패키지들(family)의 보충을 정리한다. groups는 본체, family 순서다.
 * 출처와 제조사가 같은 번호를 서로 다른 패키지에 적기도 한다(CVE-2025-41249는 출처가 spring-core,
 * 제조사가 spring-beans). 출처가 이 가운데 하나에서 아는 번호는 따로 보충하지 않고, 제조사가
 * 시작까지 적은 범위만 출처의 기록에 더한다. trusted는 제조사가 계열마다 범위를 정확히 적는지다.
 */
export function foldSupplements(
	groups: Vulnerability[][],
	published: string[],
	scheme: VersionScheme,
	trusted: boolean
): Vulnerability[][] {
	const reviewed = new Map<string, Vulnerability>();
	for (const vulnerability of groups.flat()) {
		if (vulnerability.unreviewed) continue;
		for (const id of idsOf(vulnerability)) {
			if (!reviewed.has(id)) reviewed.set(id, vulnerability);
		}
	}
	const beyond = new Map<Vulnerability, Interval[]>();
	const kept = groups.map((group) =>
		group.filter((vulnerability) => {
			if (!vulnerability.unreviewed) return true;
			const known = idsOf(vulnerability)
				.map((id) => reviewed.get(id))
				.find((match) => match !== undefined);
			if (!known) return true;
			const bounded = vulnerability.intervals.filter(({ introduced }) => introduced);
			beyond.set(known, [...(beyond.get(known) ?? []), ...(trusted ? bounded : [])]);
			return false;
		})
	);
	return kept.map((group) =>
		group.map((vulnerability) =>
			widen(vulnerability, beyond.get(vulnerability) ?? [], published, scheme)
		)
	);
}
