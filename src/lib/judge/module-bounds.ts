import type { Interval } from '#lib/data/types.ts';
import { npmScheme } from '#lib/versions/npm.ts';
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
