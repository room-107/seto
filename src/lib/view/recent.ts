import type { KnownSeverity, PackageData } from '#lib/data/types.ts';

export const MAX_RECENT = 5;

/** 최근 취약점 목록의 한 줄. 미리 만든 HTML에 들어가므로 보이는 값만 담는다. */
export type RecentVulnerability = {
	id: string;
	title: string;
	severity: KnownSeverity;
	published: string;
	/** 제목이 번역문이다. 아니면 영어 원문이다. */
	translated: boolean;
};

/** 본체의 취약점을 최근에 공개된 것부터 고른다. 공개일이 같으면 데이터의 순서다. */
export function recentVulnerabilities({ vulnerabilities }: PackageData): RecentVulnerability[] {
	return vulnerabilities
		.toSorted((a, b) => b.published.localeCompare(a.published))
		.slice(0, MAX_RECENT)
		.map(({ id, title, severity, published, original }) => ({
			id,
			title,
			severity,
			published,
			translated: original !== undefined
		}));
}
