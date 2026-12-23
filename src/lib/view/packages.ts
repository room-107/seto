import type { IdIndex, PackageListItem } from '#lib/data/types.ts';
import { languageOf, type LanguageId } from '#lib/roles.ts';
import type { HomeQuery, HomeSort, HomeSortKey } from './query.ts';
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

/** 붙임표가 없는 이름이 이보다 길면 메인 표의 첫 열에 한 줄로 들어가지 않는다. */
const UNBROKEN = 26;

/** 이름이나 파일 경로를 `.`, `/`, `:` 뒤에서 나눈다. 이으면 원래 글자다. */
export function segments(text: string): { at: number; text: string }[] {
	return [...text.matchAll(/[^./:]*[./:]+|[^./:]+/g)].map((match) => ({
		at: match.index,
		text: match[0]
	}));
}

/**
 * 긴 이름을 줄을 바꿀 수 있는 자리로 나눈다. 구분자는 앞줄에 남는다.
 * 붙임표가 있는 이름은 브라우저가 거기서 줄을 바꾸므로 그대로 둔다.
 */
export function nameParts(name: string): { at: number; text: string }[] {
	if (name.length <= UNBROKEN || name.includes('-')) return [{ at: 0, text: name }];
	return segments(name);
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

type Named = { name: string; slug: string };

/** `@sveltejs/kit`과 `.NET`처럼 앞에 붙은 기호와 대소문자는 견주지 않는다. */
const alphabetKey = (name: string) => name.replace(/^[^\p{L}\p{N}]+/u, '').toLowerCase();

/** 언어 설정에 따라 달라지지 않게 글자 번호로 견준다. */
const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** 화면에 보이는 이름의 알파벳순. */
export const byName = (a: Named, b: Named): number =>
	compareText(alphabetKey(a.name), alphabetKey(b.name)) || compareText(a.slug, b.slug);

const SORT_VALUES: Record<
	Exclude<HomeSortKey, 'name'>,
	(summary: PackageListItem) => string | number | undefined
> = {
	released: ({ latestReleased }) => latestReleased || undefined,
	published: ({ recent }) => recent?.published,
	total: ({ total }) => total,
	status: ({ latestCount }) => Number(latestCount > 0)
};

/** 알파벳순으로 온 목록을 다시 놓는다. 값이 없는 줄은 방향과 상관없이 맨 뒤고, 값이 같으면 알파벳순이다. */
export function sortPackages(matches: PackageMatch[], sort: HomeSort | undefined): PackageMatch[] {
	if (!sort) return matches;
	const { key, direction } = sort;
	const sign = direction === 'ascending' ? 1 : -1;
	if (key === 'name') return matches.toSorted((a, b) => sign * byName(a.summary, b.summary));
	const valueOf = SORT_VALUES[key];
	return matches.toSorted((a, b) => {
		const [left, right] = [valueOf(a.summary), valueOf(b.summary)];
		if (left === undefined || right === undefined) {
			return Number(left === undefined) - Number(right === undefined);
		}
		return left === right ? 0 : sign * (left < right ? -1 : 1);
	});
}

/** 화면 이름이나, 그 줄이 다루는 저장소의 패키지 이름(Spring Framework의 spring-webmvc)에 검색어가 있는지. */
function isNamed(summary: PackageListItem, q: string): boolean {
	return [summary.name, ...(summary.packages ?? [])].some((name) => name.toLowerCase().includes(q));
}
