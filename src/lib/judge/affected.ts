import type { Interval } from '#lib/data/types.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import type { OsvAffected, OsvEvent } from './osv.ts';

/** 한 패키지에 대해 취약점이 말하는 영향 범위. 버전은 모두 scheme.normalize를 거친 값이다. */
export type AffectedSpec = { intervals: Interval[]; exact: string[] };

type Bound = { kind: 'introduced' | 'fixed' | 'lastAffected'; version?: string };

const KNOWN_UPPER_BOUND = /^\s*(<=|<)\s*(\S+)\s*$/;

function toBound(event: OsvEvent, scheme: VersionScheme): Bound | undefined {
	if (event.introduced !== undefined) {
		if (event.introduced === '0') return { kind: 'introduced' };
		const version = scheme.normalize(event.introduced);
		return version ? { kind: 'introduced', version } : undefined;
	}
	const [kind, raw] =
		event.fixed !== undefined
			? (['fixed', event.fixed] as const)
			: (['lastAffected', event.last_affected] as const);
	const version = raw === undefined ? undefined : scheme.normalize(raw);
	return version ? { kind, version } : undefined;
}

/** fixed와 last_affected가 모두 없는 범위에 GitHub이 따로 적어 둔 상한을 붙인다. */
function withKnownUpperBound(
	open: Interval,
	knownRange: string | undefined,
	scheme: VersionScheme
): Interval {
	const match = knownRange ? KNOWN_UPPER_BOUND.exec(knownRange) : null;
	const version = match ? scheme.normalize(match[2]) : undefined;
	if (!match || !version) return open;
	return match[1] === '<' ? { ...open, before: version } : { ...open, lastAffected: version };
}

export function toAffectedSpec(affected: OsvAffected, scheme: VersionScheme): AffectedSpec {
	const intervals: Interval[] = [];
	for (const range of affected.ranges ?? []) {
		if (range.type === 'GIT') continue;
		const parsed = range.events.map((event) => toBound(event, scheme));
		// 읽을 수 없는 경계(2.5.0-NA 같은)가 하나라도 있으면 범위 전체를 버린다.
		// 경계 하나만 빼면 위쪽이 열려 모든 버전이 걸린다. OSV도 이런 범위는 판정에 쓰지 않는다.
		if (parsed.some((bound) => bound === undefined)) continue;
		const bounds = (parsed as Bound[]).sort((a, b) =>
				a.version === undefined ? -1 : b.version === undefined ? 1 : scheme.compare(a.version, b.version)
			);
		let open: Interval | undefined;
		for (const bound of bounds) {
			if (bound.kind === 'introduced') {
				open ??= bound.version ? { introduced: bound.version } : {};
			} else if (open) {
				intervals.push({ ...open, [bound.kind]: bound.version });
				open = undefined;
			}
		}
		if (open) {
			intervals.push(
				withKnownUpperBound(
					open,
					affected.database_specific?.last_known_affected_version_range,
					scheme
				)
			);
		}
	}
	const exact = (affected.versions ?? [])
		.map((version) => scheme.normalize(version))
		.filter((version) => version !== undefined);
	return { intervals, exact };
}

export function mergeSpecs(specs: AffectedSpec[]): AffectedSpec {
	const intervals = new Map<string, Interval>();
	for (const spec of specs) {
		for (const interval of spec.intervals) intervals.set(JSON.stringify(interval), interval);
	}
	return {
		intervals: [...intervals.values()],
		exact: [...new Set(specs.flatMap((spec) => spec.exact))]
	};
}

export function inInterval(version: string, interval: Interval, scheme: VersionScheme): boolean {
	const { introduced, fixed, before, lastAffected } = interval;
	return (
		(introduced === undefined || scheme.compare(version, introduced) >= 0) &&
		(fixed === undefined || scheme.compare(version, fixed) < 0) &&
		(before === undefined || scheme.compare(version, before) < 0) &&
		(lastAffected === undefined || scheme.compare(version, lastAffected) <= 0)
	);
}

/**
 * 나열된 버전은 글자가 아니라 버전 규칙으로 견준다.
 * 출처가 `2020.04.05.2`로 적은 것은 저장소의 `2020.4.5.2`와 같은 버전이다(certifi).
 */
export function isAffected(version: string, spec: AffectedSpec, scheme: VersionScheme): boolean {
	return (
		spec.exact.includes(version) ||
		spec.intervals.some((interval) => inInterval(version, interval, scheme)) ||
		spec.exact.some((listed) => scheme.compare(listed, version) === 0)
	);
}
