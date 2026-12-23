import type { Interval } from '#lib/data/types.ts';
import { npmScheme } from '#lib/versions/npm.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import { inInterval } from './affected.ts';

/**
 * Go 모듈 경로가 맡는 버전. /vN 경로는 [from, before)만, 기본 경로는 exclude를 뺀 나머지 전부다.
 * 한 취약점 기록이 경로마다 범위를 따로 적어서, 각 범위를 그 경로가 맡는 버전으로 줄여 합친다.
 */
export type Bounds = { from?: string; before?: string; exclude: [string, string][] };

const below = (version: string, limit: string) => npmScheme.compare(version, limit) < 0;

/** 범위의 위쪽 끝이 limit보다 아래에서 끝나는지. */
function endsBefore(interval: Interval, limit: string): boolean {
	const exclusive = interval.fixed ?? interval.before;
	if (exclusive) return !below(limit, exclusive);
	return interval.lastAffected !== undefined && below(interval.lastAffected, limit);
}

/** 범위를 [from, before) 안으로 줄인다. 겹치지 않으면 undefined. */
function clampTo(interval: Interval, from?: string, before?: string): Interval | undefined {
	if (from && endsBefore(interval, from)) return undefined;
	if (before && interval.introduced && !below(interval.introduced, before)) return undefined;
	const introduced =
		from && (!interval.introduced || below(interval.introduced, from)) ? from : interval.introduced;
	const upper = before && !endsBefore(interval, before) ? { before } : upperOf(interval);
	return { ...(introduced ? { introduced } : {}), ...upper };
}

function upperOf({ fixed, before, lastAffected }: Interval): Interval {
	return {
		...(fixed ? { fixed } : {}),
		...(before ? { before } : {}),
		...(lastAffected ? { lastAffected } : {})
	};
}

/** 범위에서 [start, end)를 도려낸다. 앞뒤로 두 조각이 남을 수 있다. */
function cutOut(interval: Interval, [start, end]: [string, string]): Interval[] {
	return [clampTo(interval, undefined, start), clampTo(interval, end)].filter(
		(part) => part !== undefined
	);
}

/** 한 모듈 경로의 기록은 그 경로가 맡는 버전에만 해당한다. 밖으로 나가는 부분은 잘라 낸다. */
export function restrict(interval: Interval, bounds: Bounds): Interval[] {
	const clamped = clampTo(interval, bounds.from, bounds.before);
	if (!clamped) return [];
	return bounds.exclude.reduce<Interval[]>(
		(parts, range) => parts.flatMap((part) => cutOut(part, range)),
		[clamped]
	);
}

export function covers(version: string, bounds: Bounds): boolean {
	return (
		inInterval(version, { introduced: bounds.from, before: bounds.before }, npmScheme) &&
		!bounds.exclude.some(([start, end]) =>
			inInterval(version, { introduced: start, before: end }, npmScheme)
		)
	);
}

const INCOMPATIBLE = '+incompatible';

/**
 * 기본 경로에 +incompatible로만 올라온 버전(v3.1.0+incompatible).
 * 같은 번호가 /vN 경로에도 있으면 표는 그쪽 것을 쓰므로 뺀다.
 */
export function incompatibleOnly(
	baseTags: readonly string[],
	pathTags: readonly string[]
): string[] {
	const proper = new Set(pathTags);
	return baseTags.filter(
		(tag) => tag.includes(INCOMPATIBLE) && !proper.has(tag.replace(INCOMPATIBLE, ''))
	);
}

/**
 * 기본 경로의 범위는 /vN 경로가 맡는 메이저에서 잘려 나간다. 그래도 그 메이저 안에서
 * 기본 경로에만 있는 버전에는 해당한다. 잘려 나간 부분에 드는 그런 버전을 고른다.
 */
export function strandedIn(
	intervals: readonly Interval[],
	bounds: Bounds,
	versions: readonly string[]
): string[] {
	return versions.filter(
		(version) =>
			!covers(version, bounds) &&
			intervals.some((interval) => inInterval(version, interval, npmScheme))
	);
}

/** Go가 태그 없는 커밋에 붙이는 버전(`1.9.2-0.20260513165311-fb7336fc36c1`). 배포된 버전과 견줄 수 없다. */
const PSEUDO = /-(?:0\.|[\w.]+\.0\.)?\d{14}-[0-9a-f]{12}$/;

const upperBound = ({ fixed, before, lastAffected }: Interval) => fixed ?? before ?? lastAffected;

const isCommitRange = (interval: Interval) =>
	[interval.introduced, upperBound(interval)].some((version) => PSEUDO.test(version ?? ''));

/**
 * 제품의 릴리스 번호로 견줄 수 있는 범위. Go의 취약점 목록은 모듈 프록시에 없는 버전을 다루지 못해
 * 처음부터 끝까지 전부 해당한다고 적거나 커밋 버전으로 적는다. 둘 다 제품 버전에 대한 말이 아니다.
 */
export const releaseRanges = (intervals: Interval[]): Interval[] =>
	intervals.filter((interval) => upperBound(interval) !== undefined && !isCommitRange(interval));

/**
 * 범위만으로 제품의 모든 버전을 판정할 수 있는지. 커밋 버전으로 적힌 부분이 있거나, 가장 위쪽이 고친 버전
 * 없이 저장소의 마지막 버전에서 끝나면(docker 28.5.2) 그 뒤에 나온 버전은 알 수 없다.
 */
export function coversAllReleases(intervals: Interval[], scheme: VersionScheme): boolean {
	if (intervals.some(isCommitRange)) return false;
	const highest = releaseRanges(intervals).reduce<Interval | undefined>((top, interval) => {
		const [upper, topUpper] = [upperBound(interval), top && upperBound(top)];
		return upper && topUpper && scheme.compare(upper, topUpper) <= 0 ? top : interval;
	}, undefined);
	return highest?.fixed !== undefined;
}
