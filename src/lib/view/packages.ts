import type { IdIndex, PackageListItem } from '#lib/data/types.ts';
import { languageOf, type LanguageId } from '#lib/roles.ts';
import type { HomeQuery } from './query.ts';
import { isIdSearch } from './versions.ts';

export type PackageMatch = {
	summary: PackageListItem;
	/** 검색어와 맞은 취약점 번호. 번호로 검색했을 때만 채운다. */
	matchedIds: string[];
};

/** 패키지의 언어. 따로 적힌 언어가 저장소 종류보다 먼저다. */
export function languageOfPackage(
	summary: Pick<PackageListItem, 'ecosystem' | 'language'>
): LanguageId | undefined {
	return summary.language ?? languageOf(summary.ecosystem);
}

function inScope(summary: PackageListItem, query: Pick<HomeQuery, 'role' | 'lang'>): boolean {
	return (
		(!query.role || summary.role === query.role) &&
		(!query.lang || languageOfPackage(summary) === query.lang)
	);
}

/**
 * 메인 목록. 번호처럼 보이는 검색어는 취약점 번호로, 나머지는 패키지명으로 찾는다.
 * 번호 목록(ids)을 아직 받지 못했으면 번호 검색 결과는 비어 있다.
 */
export function findPackages(
	packages: PackageListItem[],
	query: HomeQuery,
	ids: IdIndex = {}
): PackageMatch[] {
	const q = query.q.trim().toLowerCase();
	const byId = isIdSearch(q);
	return packages
		.filter((summary) => inScope(summary, query))
		.map((summary) => ({
			summary,
			matchedIds:
				q && byId
					? (ids[summary.slug] ?? [])
							.filter((group) => group.some((id) => id.toLowerCase().includes(q)))
							.map((group) => group[0])
					: []
		}))
		.filter(
			({ summary, matchedIds }) => !q || (byId ? matchedIds.length > 0 : isNamed(summary, q))
		);
}

/** 화면 이름이나, 그 줄이 다루는 저장소의 패키지 이름(Spring Framework의 spring-webmvc)에 검색어가 있는지. */
function isNamed(summary: PackageListItem, q: string): boolean {
	return [summary.name, ...(summary.packages ?? [])].some((name) => name.toLowerCase().includes(q));
}
