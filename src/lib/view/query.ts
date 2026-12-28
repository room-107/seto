import type { SortDirection } from 'room-107-design-system';
import { LANGUAGE_IDS, ROLE_IDS, type LanguageId, type RoleId } from '#lib/roles.ts';

/** 화면 상태는 주소의 쿼리에 둔다. 이 파일이 쿼리와 상태 사이를 오가는 유일한 곳이다. */

/** 주소의 쿼리. SvelteKit이 주는 읽기 전용 값도 받는다. */
export type QueryParams = Pick<URLSearchParams, 'get' | 'toString'>;

export const SORT_KEYS = ['version', 'released', 'severity', 'total', 'cvss', 'epss'] as const;

export type SortKey = (typeof SORT_KEYS)[number];

export type Sort<Key extends string = SortKey> = { key: Key; direction: SortDirection };

/** 메인 표에서 정렬할 수 있는 열. 제품이 다르면 견줄 수 없는 버전과 취약점 번호는 없다. */
export const HOME_SORT_KEYS = ['name', 'released', 'published', 'total', 'status'] as const;

export type HomeSortKey = (typeof HOME_SORT_KEYS)[number];

export type HomeSort = Sort<HomeSortKey>;

export type HomeQuery = { q: string; role?: RoleId; lang?: LanguageId; sort?: HomeSort };

/** 알려진 취약점이 있는 버전만, 또는 없는 버전만. */
export const VULNERABILITY_STATUSES = ['affected', 'clean'] as const;

export type VulnerabilityStatus = (typeof VULNERABILITY_STATUSES)[number];

export const PACKAGE_SCREENS = ['compare', 'dependencies'] as const;

export type PackageScreen = (typeof PACKAGE_SCREENS)[number];

export type PackageQuery = {
	q: string;
	major: string;
	status?: VulnerabilityStatus;
	pre: boolean;
	/** 지원이 끝난 계열의 버전도 보인다. */
	eol: boolean;
	sort?: Sort;
	/** 모달에 연 버전. */
	at: string;
	/** 모달에 연 관련 패키지. at과 rel이 있으면 선택 모듈 목록을 이 패키지로 좁힌다. */
	in: string;
	/** at과 함께 쓴다. 그 버전에 걸린, 함께 배포되는 관련 패키지의 취약점 목록을 연다. */
	rel: boolean;
	/** 모달에 연 취약점 번호. 비교 화면에서 rel이 있으면 선택 모듈의 취약점이다. */
	cve: string;
	/** 버전 표 대신 두 버전을 견주는 화면이나, 버전이 정하는 의존성의 화면을 연다. */
	view?: PackageScreen;
	/** 비교 화면의 지금 버전과 옮길 버전. */
	from: string;
	to: string;
	/** 의존성 화면의 버전. 비어 있으면 최신 정식 버전이다. in은 거기서 모달에 연 의존성이다. */
	bom: string;
};

function oneOf<T extends string>(value: string | null, allowed: readonly T[]): T | undefined {
	return allowed.find((candidate) => candidate === value);
}

function readSort<Key extends string>(
	value: string | null,
	keys: readonly Key[]
): Sort<Key> | undefined {
	if (!value) return undefined;
	const descending = value.startsWith('-');
	const key = oneOf(descending ? value.slice(1) : value, keys);
	return key ? { key, direction: descending ? 'descending' : 'ascending' } : undefined;
}

export function readHomeQuery(params: QueryParams): HomeQuery {
	return {
		q: params.get('q') ?? '',
		role: oneOf(params.get('role'), ROLE_IDS),
		lang: oneOf(params.get('lang'), LANGUAGE_IDS),
		sort: readSort(params.get('sort'), HOME_SORT_KEYS)
	};
}

export function readPackageQuery(params: QueryParams): PackageQuery {
	return {
		q: params.get('q') ?? '',
		major: params.get('major') ?? '',
		status: oneOf(params.get('status'), VULNERABILITY_STATUSES),
		pre: params.get('pre') === '1',
		eol: params.get('eol') === '1',
		sort: readSort(params.get('sort'), SORT_KEYS),
		at: params.get('at') ?? '',
		in: params.get('in') ?? '',
		rel: params.get('rel') === '1',
		cve: params.get('cve') ?? '',
		view: oneOf(params.get('view'), PACKAGE_SCREENS),
		from: params.get('from') ?? '',
		to: params.get('to') ?? '',
		bom: params.get('bom') ?? ''
	};
}

/** 내 스택 점검의 화면 상태. 점검한 스택은 주소의 `#` 뒤나 서버, 브라우저 안에 있고 쿼리에는 없다. */
export type CheckQuery = {
	/** 짧은 링크로 공유받은 스택의 번호. */
	share: string;
	/** 입력 대신 점검한 결과를 연다. */
	result: boolean;
	kind?: (typeof STACK_KINDS)[number];
	status?: VulnerabilityStatus;
};

const STACK_KINDS = ['server', 'library'] as const;

export function readCheckQuery(params: QueryParams): CheckQuery {
	return {
		share: params.get('s') ?? '',
		result: params.get('view') === 'result',
		kind: oneOf(params.get('kind'), STACK_KINDS),
		status: oneOf(params.get('status'), VULNERABILITY_STATUSES)
	};
}

export type QueryPatch = Record<string, string | boolean | Sort<string> | undefined>;

function encode(value: QueryPatch[string]): string {
	if (value === undefined || value === false) return '';
	if (value === true) return '1';
	if (typeof value === 'string') return value;
	return `${value.direction === 'descending' ? '-' : ''}${value.key}`;
}

/** 현재 쿼리에 바뀐 값만 덮어쓴 검색 문자열. 빈 값은 주소에서 뺀다. */
export function patchSearch(current: QueryParams, patch: QueryPatch): string {
	const next = new URLSearchParams(current.toString());
	for (const [key, value] of Object.entries(patch)) {
		const encoded = encode(value);
		if (encoded) next.set(key, encoded);
		else next.delete(key);
	}
	const search = next.toString();
	return search ? `?${search}` : '';
}

/** 머리글을 누를 때마다 내림차순, 오름차순, 정렬 없음 순으로 바뀐다. */
export function nextSort<Key extends string>(
	current: Sort<Key> | undefined,
	key: Key
): Sort<Key> | undefined {
	if (current?.key !== key) return { key, direction: 'descending' };
	return current.direction === 'descending' ? { key, direction: 'ascending' } : undefined;
}

/** 메인 표의 이름은 알파벳순으로 찾는 열이라 오름차순부터 시작한다. */
export function nextHomeSort(
	current: HomeSort | undefined,
	key: HomeSortKey
): HomeSort | undefined {
	if (key !== 'name') return nextSort(current, key);
	if (current?.key !== key) return { key, direction: 'ascending' };
	return current.direction === 'ascending' ? { key, direction: 'descending' } : undefined;
}
