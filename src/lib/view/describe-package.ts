import type { PackageSummary } from '#lib/data/types.ts';
import type { Messages } from '#lib/i18n/index.ts';

/** 패키지 화면의 설명문. 검색 결과에서 패키지끼리 구별되게 지금 데이터의 값을 적는다. */
export function describePackage(
	{ name, latest, latestCount, latestSeverity, total, related, packages, recent }: PackageSummary,
	m: Messages
): string {
	return m.package.description({
		name,
		latest,
		status: latestCount
			? m.package.latestAffected(m.severity[latestSeverity], latestCount)
			: m.common.noKnown,
		total,
		// 화면이 「기본 구성」이라고 적는 조건과 같다. 여러 패키지를 묶어 센 제품도 해당한다.
		baseOnly: related.count > 0 || (packages?.length ?? 0) > 1,
		recent
	});
}
