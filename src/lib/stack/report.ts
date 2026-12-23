import type { PackageData, VersionEntry, Vulnerability } from '#lib/data/types.ts';
import type { SaferVersion } from '#lib/judge/safe.ts';
import type { RoleId } from '#lib/roles.ts';
import { SEVERITY_LEVELS } from '#lib/severity.ts';
import { modulesLeft, recommendedOf } from '#lib/view/compare.ts';
import { byName } from '#lib/view/packages.ts';
import { relatedAt, type RelatedHit } from '#lib/view/related.ts';
import { summarize, type VulnerabilityStats } from '#lib/view/versions.ts';
import type { StackCatalog, StackProduct } from './catalog.ts';
import type { StackItem } from './items.ts';
import { libraryKey, libraryOf, type Library, type LibraryChecks } from './libraries.ts';
import type { Open, OpenReason, Pin } from './types.ts';
import { findListed, matchPin, type Match } from './versions.ts';

/** 제품의 주소 이름마다 받은 데이터. failed는 받지 못한 것이다. */
export type StackData = ReadonlyMap<string, PackageData | 'failed'>;

type CheckedRow = {
	/** 이 줄로 묶인 스택들(StackItem의 id). */
	ids: string[];
	name: string;
	version: string;
	stats: VulnerabilityStats;
	vulnerabilities: Vulnerability[];
	/** 범위로 적혀 있어 가장 낮은 버전으로 확인한 것이면 그 글. 실제로 쓰는 버전은 더 높을 수 있다. */
	ranges: string[];
	files: string[];
};

/** 등록된 제품의 줄. 어떤 취약점이 걸리는지는 제품 화면의 표와 같다. */
export type ListedRow = CheckedRow & {
	product: StackProduct;
	entry: VersionEntry;
	/** 함께 배포되는 선택 모듈에 걸린 취약점. 건수에는 넣지 않는다. */
	modules: RelatedHit[];
	/** 권장 버전의 선택 모듈에 남은 취약점 수. */
	modulesAfter: number;
	/** 가장 낮은 버전에는 걸린 것이 없지만 범위 안의 다른 버전에는 있다. */
	affectedInRange?: true;
	/** 버전을 바꿀 수 있는 줄. ids는 사용자가 고르거나 범위로 적힌 스택만이다. */
	editable?: {
		ids: string[];
		origin: StackItem['origin'];
		candidates: string[];
		/** 고르기 전으로 돌리면 가는 곳. 손으로 넣은 것은 돌릴 수 없다. */
		reset?: 'floor' | 'unknown';
	};
	addedAt?: number;
};

/** 등록되지 않아 OSV에서 확인한 줄. 제품 화면이 없다. */
export type LibraryRow = CheckedRow &
	SaferVersion & {
		library: Library;
		/** 여러 아티팩트를 묶은 줄이면, 취약점 번호마다 걸린 아티팩트의 이름. */
		packages?: ReadonlyMap<string, readonly string[]>;
	};

export type StackRow = ListedRow | LibraryRow;

export const isListed = (row: StackRow): row is ListedRow => 'product' in row;

export type UnknownRow = Open & {
	ids: string[];
	name: string;
	product?: StackProduct;
	source?: StackItem['source'];
	written: string;
	/** 고를 수 있는 버전. 버전 표가 없는 스택에는 없다. */
	candidates?: string[];
	/** 고를 수 있는 버전이 모두 지원이 끝난 계열이다. */
	eol?: true;
	files: string[];
};

/** 등록되지 않은 스택을 확인하지 못한 까닭. 정확한 버전을 모르면 그 까닭(Open)이다. */
export type UnregisteredReason =
	/** 라이브러리가 아니라 OSV에 묻지 않는다. */
	| 'notLibrary'
	/** 아직 묻지 않았다. */
	| 'waiting'
	/** 공개된 버전인지 확인되지 않았다. */
	| 'unpublished'
	/** 답을 받지 못했다. */
	| 'failed';

/** 아직 등록되지 않았고 OSV에서도 확인하지 못한 스택. */
export type UnregisteredRow = Pick<UnknownRow, 'ids' | 'name' | 'source' | 'written' | 'files'> & {
	/** OSV에 물어볼 수 있는 라이브러리. */
	library?: Library;
	reason: UnregisteredReason | OpenReason;
	detail?: string;
};

export type StackReport = {
	rows: StackRow[];
	unknown: UnknownRow[];
	/** 이름의 알파벳순. */
	unregistered: UnregisteredRow[];
};

const SERVER_ROLES: ReadonlySet<RoleId> = new Set<RoleId>(['database', 'infra', 'runtime']);

export const isServer = (row: StackRow): boolean =>
	isListed(row) && SERVER_ROLES.has(row.product.role);

const modulesOf = (row: StackRow): RelatedHit[] => (isListed(row) ? row.modules : []);

/** 기본 구성이 0건이어도 선택 모듈에 걸린 것이 있으면 취약점이 있는 줄이다. */
export const isAffected = (row: StackRow): boolean =>
	row.vulnerabilities.length > 0 || modulesOf(row).length > 0;

/**
 * 걸린 것이 없어도 없다고 적지 않는 줄. 지원이 끝난 계열은 새 취약점을 평가받지 않고,
 * 범위로 적힌 것은 실제로 쓰는 버전에 취약점이 있을 수 있다.
 */
export const isUnassessed = (row: StackRow): boolean =>
	isListed(row) && !isAffected(row) && Boolean(row.entry.eol || row.affectedInRange);

const isExploited = (row: StackRow) => row.vulnerabilities.some(({ kev }) => kev);

/** 앞에 놓을 순서. 실제 공격, 가장 높은 심각도, 선택 모듈만 걸린 줄, 없다고 할 수 없는 줄, 심각도별 건수 순이고 같으면 등록된 제품이 먼저다. */
function rankOf(row: StackRow): number[] {
	const { counts } = row.stats;
	return [
		isExploited(row) ? 0 : 1,
		SEVERITY_LEVELS.indexOf(row.stats.top),
		isAffected(row) ? 0 : isUnassessed(row) ? 1 : 2,
		-counts.critical,
		-counts.high,
		-counts.moderate,
		-counts.low,
		-row.vulnerabilities.length,
		-modulesOf(row).length,
		isListed(row) ? 0 : 1
	];
}

export function compareRows(a: StackRow, b: StackRow): number {
	const [left, right] = [rankOf(a), rankOf(b)];
	const at = left.findIndex((value, index) => value !== right[index]);
	return at < 0 ? 0 : left[at] - right[at];
}

const hasAny = (data: PackageData, entry: VersionEntry) =>
	entry.vulns.length > 0 || relatedAt(data, entry).length > 0;

function isAnyAffected(data: PackageData, versions: string[]): boolean {
	const wanted = new Set(versions);
	return data.versions.some((entry) => wanted.has(entry.version) && hasAny(data, entry));
}

function toRow(
	item: StackItem,
	product: StackProduct,
	data: PackageData,
	entry: VersionEntry,
	match: Match
): ListedRow {
	const ranged = 'floor' in match;
	const atFloor = ranged && item.picked === undefined;
	const candidates =
		'candidates' in match
			? match.candidates
			: data.versions
					.filter((each) => !each.prerelease || each === entry)
					.map(({ version }) => version);
	const vulnerabilities = entry.vulns.map((index) => data.vulnerabilities[index]);
	const recommended = recommendedOf(entry);
	return {
		ids: [item.id],
		name: product.name,
		version: entry.version,
		product,
		entry,
		stats: summarize(vulnerabilities),
		vulnerabilities,
		modules: relatedAt(data, entry),
		modulesAfter: recommended ? modulesLeft(data, recommended) : 0,
		ranges: atFloor ? [item.written] : [],
		...(atFloor && !hasAny(data, entry) && isAnyAffected(data, candidates)
			? { affectedInRange: true }
			: {}),
		files: item.files,
		...(item.origin === 'hand' || item.picked !== undefined || ranged
			? {
					editable: {
						ids: [item.id],
						origin: item.origin,
						candidates,
						...(item.origin === 'hand' ? {} : { reset: ranged ? 'floor' : 'unknown' })
					}
				}
			: {}),
		...(item.addedAt === undefined ? {} : { addedAt: item.addedAt })
	};
}

const union = (a: string[], b: string[]) => [...new Set([...a, ...b])];

const mergeChecked = (a: CheckedRow, b: CheckedRow) => ({
	ids: [...a.ids, ...b.ids],
	ranges: union(a.ranges, b.ranges),
	files: union(a.files, b.files)
});

/**
 * 적힌 모양만 다른 같은 버전(v1.2.0, 1.2.0)은 한 줄로 합친다. 한 파일에는 버전이, 다른 파일에는 그 버전에서
 * 시작하는 범위가 적혀 있어도 한 줄이고, 범위로 적힌 쪽은 더 높을 수 있으므로 ranges를 남긴다.
 */
function mergeRows(a: ListedRow, b: ListedRow): ListedRow {
	const editable =
		a.editable && b.editable
			? { ...a.editable, ids: [...a.editable.ids, ...b.editable.ids] }
			: (a.editable ?? b.editable);
	return {
		...a,
		...mergeChecked(a, b),
		...(a.affectedInRange || b.affectedInRange ? { affectedInRange: true } : {}),
		...(editable ? { editable } : {})
	};
}

/** `3.13-slim`과 `3.13-alpine`처럼 같은 까닭으로 같은 버전들 가운데 하나인 것은 한 번만 묻는다. */
function mergeUnknown(a: UnknownRow, b: UnknownRow): UnknownRow {
	return {
		...a,
		ids: [...a.ids, ...b.ids],
		files: union(a.files, b.files),
		written: a.written === b.written ? a.written : (a.detail ?? a.written)
	};
}

const isPickable = (row: UnknownRow) => Boolean(row.candidates?.length);

/** 공개된 이름이 아니라 등록된 스택인지도 알 수 없다. */
const isNameless = (item: StackItem): item is StackItem & { pin: Extract<Pin, { kind: 'open' }> } =>
	item.pin.kind === 'open' &&
	(item.pin.reason === 'registry' ||
		item.pin.reason === 'direct' ||
		(item.pin.reason === 'variable' && item.name.includes('$')));

/** 항목 하나를 판정한다. 버전이 하나로 정해지지 않으면 까닭과 함께, 등록되지 않은 스택이면 undefined를 돌려준다. */
function judge(
	item: StackItem,
	product: StackProduct | undefined,
	data: StackData
): ListedRow | UnknownRow | undefined {
	const unknown = (open: Open & Pick<UnknownRow, 'candidates' | 'eol'>): UnknownRow => ({
		ids: [item.id],
		name: product ? product.name : item.name,
		...(product ? { product } : {}),
		...(item.source ? { source: item.source } : {}),
		written: item.written,
		files: item.files,
		...open
	});
	if (!product) return isNameless(item) ? unknown(item.pin) : undefined;
	const found = data.get(product.slug);
	if (!found || found === 'failed') return unknown({ reason: 'unavailable' });

	const match = matchPin(found, item.pin, item.written);
	const picked = item.picked === undefined ? undefined : findListed(found, item.picked);
	const known = 'version' in match ? match.version : 'floor' in match ? match.floor : undefined;
	const version = picked ?? known;
	const entry = found.versions.find((candidate) => candidate.version === version);
	if (!entry) {
		if (!('reason' in match)) return unknown({ reason: 'unlisted' });
		const choices = new Set(match.candidates);
		const retired =
			choices.size > 0 &&
			found.versions.every(({ version: each, eol }) => eol || !choices.has(each));
		return unknown({ ...match, ...(retired ? { eol: true } : {}) });
	}
	return toRow(item, product, found, entry, match);
}

/** 등록되지 않은 스택 하나. OSV에서 확인한 결과가 있으면 그 줄이고, 아니면 까닭과 함께 돌려준다. */
function judgeUnregistered(item: StackItem, checks: LibraryChecks): LibraryRow | UnregisteredRow {
	const { id, name, source, written, files, pin } = item;
	const library = libraryOf(item);
	const check = library && checks.get(libraryKey(library));
	if (library && (check?.status === 'affected' || check?.status === 'clean')) {
		const affected = check.status === 'affected' ? check : undefined;
		const vulnerabilities = affected?.vulnerabilities ?? [];
		return {
			ids: [id],
			name,
			version: library.version,
			library,
			stats: summarize(vulnerabilities),
			vulnerabilities,
			ranges: library.range === undefined ? [] : [library.range],
			files,
			...(affected?.safe ? { safe: affected.safe } : {}),
			...(affected?.saferLine ? { saferLine: affected.saferLine } : {})
		};
	}
	const why = ((): Pick<UnregisteredRow, 'reason' | 'detail'> => {
		if (check) return { reason: check.status === 'failed' ? 'failed' : 'unpublished' };
		if (library) return { reason: 'waiting' };
		if (source === 'docker' || source === 'runtime' || pin.kind !== 'open') {
			return { reason: 'notLibrary' };
		}
		return { reason: pin.reason, ...(pin.detail === undefined ? {} : { detail: pin.detail }) };
	})();
	return {
		ids: [id],
		name,
		...(source ? { source } : {}),
		written,
		files,
		...(library ? { library } : {}),
		...why
	};
}

/**
 * 스택마다 버전 표의 줄을 찾는다. 어떤 취약점이 걸리는지는 표의 값을 그대로 쓴다.
 * 버전이 하나로 정해지지 않은 것은 판정하지 않고 까닭과 함께 따로 둔다.
 */
export function buildReport(
	items: StackItem[],
	data: StackData,
	catalog: Pick<StackCatalog, 'products'>,
	checks: LibraryChecks = new Map()
): StackReport {
	const products = new Map(catalog.products.map((product) => [product.slug, product]));
	const rows = new Map<string, ListedRow>();
	const libraries = new Map<string, LibraryRow>();
	const unknown = new Map<string, UnknownRow>();
	const unregistered: UnregisteredRow[] = [];

	for (const item of items) {
		const judged = judge(item, item.slug ? products.get(item.slug) : undefined, data);
		if (!judged) {
			const row = judgeUnregistered(item, checks);
			if ('stats' in row) {
				const key = libraryKey(row.library);
				const same = libraries.get(key);
				libraries.set(key, same ? { ...same, ...mergeChecked(same, row) } : row);
			} else unregistered.push(row);
		} else if ('entry' in judged) {
			const key = `${judged.product.slug}\n${judged.entry.version}`;
			const same = rows.get(key);
			rows.set(key, same ? mergeRows(same, judged) : judged);
		} else {
			const which = judged.reason === 'series' ? judged.detail : judged.written;
			const from = judged.product?.slug ?? judged.source;
			const key = [from, judged.name, judged.reason, which].join('\n');
			const same = unknown.get(key);
			unknown.set(key, same ? mergeUnknown(same, judged) : judged);
		}
	}
	return {
		rows: [...rows.values(), ...libraries.values()].toSorted(compareRows),
		// 버전만 고르면 확인할 수 있는 것을 앞에 둔다.
		unknown: [...unknown.values()].toSorted(
			(a, b) => Number(isPickable(b)) - Number(isPickable(a))
		),
		unregistered: unregistered.toSorted((a, b) =>
			byName({ name: a.name, slug: a.ids[0] }, { name: b.name, slug: b.ids[0] })
		)
	};
}

export type KindFilter = '' | 'server' | 'library';
export type StatusFilter = '' | 'affected' | 'clean';

export function filterByKind(rows: StackRow[], kind: KindFilter): StackRow[] {
	return kind ? rows.filter((row) => isServer(row) === (kind === 'server')) : rows;
}

export function filterByStatus(rows: StackRow[], status: StatusFilter): StackRow[] {
	if (!status) return rows;
	return rows.filter((row) =>
		status === 'affected' ? isAffected(row) : !isAffected(row) && !isUnassessed(row)
	);
}

/** 그 제품에서 이미 목록에 있는 버전. 같은 버전을 두 번 넣지 않게 한다. */
export const versionsInUse = (report: StackReport, slug: string): Set<string> =>
	new Set(
		report.rows
			.filter(isListed)
			.filter(({ product }) => product.slug === slug)
			.map(({ version }) => version)
	);
