import type { Interval } from '#lib/data/types.ts';

/**
 * Redis 기록은 여러 계열이 영향을 받아도 최신 계열의 수정 버전 하나만 적는 경우가 있다.
 * NVD가 분석한 분기별 범위가 있으면 그 범위를 쓰고, CNA가 여러 구간의 시작과 끝을 적은
 * 경우에만 같이 쓴다. NVD가 7.4 계열을 아예 빠뜨린 공지가 있기 때문이다.
 */
export function redisRanges(manufacturer: Interval[], analysed: Interval[]): Interval[] {
	if (!analysed.length) return manufacturer;
	if (manufacturer.length < 2) return analysed;
	return [
		...analysed,
		...manufacturer.filter(
			({ introduced, fixed, lastAffected }) => introduced && (fixed || lastAffected)
		)
	];
}
