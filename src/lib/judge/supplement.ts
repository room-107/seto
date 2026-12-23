import type { Interval } from '#lib/data/types.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';

const upperOf = (interval: Interval) => interval.fixed ?? interval.before ?? interval.lastAffected;

/**
 * 제조사는 지원 중인 계열만 평가해서 적는다(PHP는 8.2부터만 적었지만 실제로는 7.3부터 영향받았다).
 * 그래서 제조사가 평가하지 않은 옛 계열만 다른 분석(NVD)의 범위로 채운다.
 *
 * - 제조사가 말한 가장 낮은 버전부터 위쪽은 제조사 값만 쓴다. 처음부터라고 적었으면 채울 곳이 없다.
 * - `assessedLines`는 취약점이 공개된 날 지원 중이던 계열이다. 제조사가 이 계열을 적지 않았으면
 *   영향이 없다는 뜻이므로 채우지 않는다(PostgreSQL은 18만 적었는데 NVD는 14~17도 적었다).
 */
export function supplementBelow(
	vendor: readonly Interval[],
	analysed: readonly Interval[],
	scheme: VersionScheme,
	assessedLines: readonly string[] = []
): Interval[] {
	if (!vendor.length || vendor.some((interval) => interval.introduced === undefined)) return [];
	const vendorFloor = vendor
		.map((interval) => interval.introduced as string)
		.sort(scheme.compare)[0];
	return analysed.flatMap((interval) => {
		const start = interval.introduced;
		if (start !== undefined) {
			if (scheme.compare(start, vendorFloor) >= 0) return [];
			if (assessedLines.includes(scheme.line(start))) return [];
		}
		// 제조사가 말한 버전이나 제조사가 평가한 계열에 닿으면 그 앞에서 끊는다.
		const floor = [vendorFloor, ...assessedLines]
			.filter((bound) => start === undefined || scheme.compare(bound, start) > 0)
			.sort(scheme.compare)[0];
		const upper = upperOf(interval);
		if (upper === undefined || scheme.compare(upper, floor) >= 0) {
			return [{ ...(start ? { introduced: start } : {}), before: floor }];
		}
		return [interval];
	});
}
