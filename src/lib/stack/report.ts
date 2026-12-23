import type { PackageData, VersionEntry, Vulnerability } from '#lib/data/types.ts';
import type { RoleId } from '#lib/roles.ts';
import { SEVERITY_LEVELS } from '#lib/severity.ts';
import { modulesLeft, recommendedOf } from '#lib/view/compare.ts';
import { byName } from '#lib/view/packages.ts';
import { relatedAt, type RelatedHit } from '#lib/view/related.ts';
import { summarize, type VulnerabilityStats } from '#lib/view/versions.ts';
import type { StackCatalog, StackProduct } from './catalog.ts';
import type { StackItem } from './items.ts';
import type { Open, Pin } from './types.ts';
import { findListed, matchPin } from './versions.ts';

/** 제품의 주소 이름마다 받은 데이터. failed는 받지 못한 것이다. */
export type StackData = ReadonlyMap<string, PackageData | 'failed'>;

export type StackRow = {
	/** 이 줄로 묶인 스택들(StackItem의 id). */
	ids: string[];
	product: StackProduct;
	entry: VersionEntry;
	stats: VulnerabilityStats;
	vulnerabilities: Vulnerability[];
	/** 함께 배포되는 선택 모듈에 걸린 취약점. 건수에는 넣지 않는다. */
	modules: RelatedHit[];
	/** 권장 버전의 선택 모듈에 남은 취약점 수. */
	modulesAfter: number;
	files: string[];
	/** 사용자가 버전을 고른 줄. ids는 그렇게 고른 스택만이다. */
	editable?: { ids: string[]; origin: StackItem['origin']; candidates: string[] };
	addedAt?: number;
};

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

/** 아직 등록되지 않은 스택. 버전을 알아도 취약점을 확인할 데이터가 없다. */
export type UnregisteredRow = Pick<UnknownRow, 'ids' | 'name' | 'source' | 'written' | 'files'>;

export type StackReport = {
	rows: StackRow[];
	unknown: UnknownRow[];
	/** 이름의 알파벳순. */
	unregistered: UnregisteredRow[];
};

const SERVER_ROLES: ReadonlySet<RoleId> = new Set<RoleId>(['database', 'infra', 'runtime']);

export const isServer = (row: StackRow): boolean => SERVER_ROLES.has(row.product.role);

/** 기본 구성이 0건이어도 선택 모듈에 걸린 것이 있으면 취약점이 있는 줄이다. */
export const isAffected = (row: StackRow): boolean =>
	row.vulnerabilities.length > 0 || row.modules.length > 0;

/** 지원이 끝난 계열은 새 취약점을 평가받지 않아, 걸린 것이 없어도 없다고 적지 않는다. */
export const isUnassessed = (row: StackRow): boolean => !isAffected(row) && Boolean(row.entry.eol);

const isExploited = (row: StackRow) => row.vulnerabilities.some(({ kev }) => kev);

/** 앞에 놓을 순서. 실제 공격, 가장 높은 심각도, 선택 모듈만 걸린 줄, 지원이 끝난 줄, 심각도별 건수 순이다. */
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
		-row.modules.length
	];
}

function compareRows(a: StackRow, b: StackRow): number {
	const [left, right] = [rankOf(a), rankOf(b)];
	const at = left.findIndex((value, index) => value !== right[index]);
	return at < 0 ? 0 : left[at] - right[at];
}

function toRow(
	item: StackItem,
	product: StackProduct,
	data: PackageData,
	entry: VersionEntry,
	candidates: string[]
): StackRow {
	const vulnerabilities = entry.vulns.map((index) => data.vulnerabilities[index]);
	const recommended = recommendedOf(entry);
	return {
		ids: [item.id],
		product,
		entry,
		stats: summarize(vulnerabilities),
		vulnerabilities,
		modules: relatedAt(data, entry),
		modulesAfter: recommended ? modulesLeft(data, recommended) : 0,
		files: item.files,
		...(item.origin === 'hand' || item.picked !== undefined
			? { editable: { ids: [item.id], origin: item.origin, candidates } }
			: {}),
		...(item.addedAt === undefined ? {} : { addedAt: item.addedAt })
	};
}

const union = (a: string[], b: string[]) => [...new Set([...a, ...b])];

/** 적힌 모양만 다른 같은 버전(v1.2.0, 1.2.0)은 한 줄로 합친다. */
function mergeRows(a: StackRow, b: StackRow): StackRow {
	const editable =
		a.editable && b.editable
			? { ...a.editable, ids: [...a.editable.ids, ...b.editable.ids] }
			: (a.editable ?? b.editable);
	return {
		...a,
		ids: [...a.ids, ...b.ids],
		files: union(a.files, b.files),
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
): StackRow | UnknownRow | undefined {
	const unknown = (open: Open & Pick<UnknownRow, 'candidates' | 'eol'>): UnknownRow => ({
		ids: [item.id],
		name: product && !item.member ? product.name : item.name,
		...(product ? { product } : {}),
		...(item.source ? { source: item.source } : {}),
		written: item.written,
		files: item.files,
		...open
	});
	if (!product) return isNameless(item) ? unknown(item.pin) : undefined;
	if (item.member) return unknown({ reason: 'separate' });
	const found = data.get(product.slug);
	if (!found || found === 'failed') return unknown({ reason: 'unavailable' });

	const match = matchPin(found, item.pin, item.written);
	const picked = item.picked === undefined ? undefined : findListed(found, item.picked);
	const version = picked ?? ('version' in match ? match.version : undefined);
	const entry = found.versions.find((candidate) => candidate.version === version);
	if (!entry) {
		if ('version' in match) return unknown({ reason: 'unlisted' });
		const choices = new Set(match.candidates);
		const retired =
			choices.size > 0 &&
			found.versions.every(({ version: each, eol }) => eol || !choices.has(each));
		return unknown({ ...match, ...(retired ? { eol: true } : {}) });
	}
	const candidates =
		'version' in match
			? found.versions
					.filter((each) => !each.prerelease || each === entry)
					.map(({ version: each }) => each)
			: match.candidates;
	return toRow(item, product, found, entry, candidates);
}

/**
 * 스택마다 버전 표의 줄을 찾는다. 어떤 취약점이 걸리는지는 표의 값을 그대로 쓴다.
 * 버전이 하나로 정해지지 않은 것은 판정하지 않고 까닭과 함께 따로 둔다.
 */
export function buildReport(
	items: StackItem[],
	data: StackData,
	catalog: Pick<StackCatalog, 'products'>
): StackReport {
	const products = new Map(catalog.products.map((product) => [product.slug, product]));
	const rows = new Map<string, StackRow>();
	const unknown = new Map<string, UnknownRow>();
	const unregistered: UnregisteredRow[] = [];

	for (const item of items) {
		const judged = judge(item, item.slug ? products.get(item.slug) : undefined, data);
		if (!judged) {
			const { id, name, source, written, files } = item;
			unregistered.push({ ids: [id], name, ...(source ? { source } : {}), written, files });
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
		rows: [...rows.values()].toSorted(compareRows),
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
		report.rows.filter(({ product }) => product.slug === slug).map(({ entry }) => entry.version)
	);
