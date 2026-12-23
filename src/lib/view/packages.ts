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

/** 붙임표 없이 이만큼 이어지는 이름은 표의 첫 열에 한 줄로 들어가지 않는다. */
const UNBROKEN = 34;

/**
 * 긴 이름을 줄을 바꿀 수 있는 자리로 나눈다. 구분자는 앞줄에 남는다.
 * 붙임표가 있는 이름은 브라우저가 거기서 줄을 바꾸므로 그대로 둔다.
 */
export function nameParts(name: string): { at: number; text: string }[] {
	if (name.split(/[-\s]/).every((part) => part.length <= UNBROKEN)) return [{ at: 0, text: name }];
	return [...name.matchAll(/[^./:]*[./:]+|[^./:]+/g)].map((match) => ({
		at: match.index,
		text: match[0]
	}));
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
