import type { PackageSummary, SiteIndex } from '#lib/data/types.ts';

/** 패키지 화면의 설명문과 미리 만든 HTML에 적히는 값. EPSS처럼 매일 바뀌는 값은 들어 있지 않다. */
const shown = ({ name, latest, latestSeverity, latestCount, total, recent }: PackageSummary) =>
	JSON.stringify([name, latest, latestSeverity, latestCount, total, recent?.id, recent?.published]);

/** 주소에서 언어를 뺀 나머지. 홈은 빈 문자열이다. */
const slugOf = (url: string) => new URL(url).pathname.split('/').slice(2).join('/');

/** 사이트맵의 주소 가운데 두 수집 결과 사이에 보이는 값이 바뀐 화면. 하나라도 바뀌면 목록이 있는 홈도 바뀐다. */
export function changedUrls(
	urls: readonly string[],
	before: Pick<SiteIndex, 'packages'>,
	after: Pick<SiteIndex, 'packages'>
): string[] {
	const old = new Map(before.packages.map((summary) => [summary.slug, shown(summary)]));
	const changed = new Set(
		after.packages
			.filter((summary) => old.get(summary.slug) !== shown(summary))
			.map(({ slug }) => slug)
	);
	if (changed.size) changed.add('');
	return urls.filter((url) => changed.has(slugOf(url)));
}
