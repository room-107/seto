import type { Interval } from '#lib/data/types.ts';

export type LineVersion = { version: string; line: string; affected: boolean };

/**
 * 버전마다 영향 여부를 아는 출처(`22.x`가 취약하고 `^22.23.4`에서 고쳤다는 식)를 범위로 바꾼다.
 * 영향받는 버전이 이어지는 구간마다 범위 하나다. 같은 계열에서 고친 버전이 나오면 거기가 수정 버전이고,
 * 고치지 않은 채 계열이 끝나 다음 계열의 영향 없는 버전에서 끊기면 수정 버전 없는 상한이다.
 * 맨 끝까지 영향받으면 끝이 없다. versions는 낮은 버전부터 순서대로 준다.
 */
export function toLineIntervals(versions: readonly LineVersion[]): Interval[] {
	const intervals: Interval[] = [];
	let start: string | undefined;
	versions.forEach((current, index) => {
		if (!current.affected) return;
		start ??= current.version;
		const next = versions[index + 1];
		if (next?.affected) return;
		if (!next) intervals.push({ introduced: start });
		else if (next.line === current.line) intervals.push({ introduced: start, fixed: next.version });
		else intervals.push({ introduced: start, before: next.version });
		start = undefined;
	});
	return intervals;
}
