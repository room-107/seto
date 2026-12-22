import type { Interval } from '#lib/data/types.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';

const upperOf = (interval: Interval) => interval.fixed ?? interval.before ?? interval.lastAffected;

/**
 * 제조사는 지원 중인 계열만 적는다(PHP는 8.2부터만 적었지만 실제로는 7.3부터 영향받았다).
 * 제조사가 말한 가장 낮은 버전보다 아래쪽은 다른 분석(NVD)의 범위로 채운다.
 * 제조사가 말한 버전부터 위쪽은 제조사 값만 쓴다. 제조사가 처음부터라고 적었으면 채울 곳이 없다.
 */
export function supplementBelow(
	vendor: readonly Interval[],
	analysed: readonly Interval[],
	scheme: VersionScheme
): Interval[] {
	if (!vendor.length || vendor.some((interval) => interval.introduced === undefined)) return [];
	const floor = vendor
		.map((interval) => interval.introduced as string)
		.sort(scheme.compare)[0];
	return analysed.flatMap((interval) => {
		if (interval.introduced !== undefined && scheme.compare(interval.introduced, floor) >= 0) {
			return [];
		}
		const upper = upperOf(interval);
		// 위쪽 경계가 제조사 범위에 닿거나 넘으면 제조사가 말한 버전 앞에서 끊는다.
		if (upper === undefined || scheme.compare(upper, floor) >= 0) {
			return [{ ...(interval.introduced ? { introduced: interval.introduced } : {}), before: floor }];
		}
		return [interval];
	});
}
