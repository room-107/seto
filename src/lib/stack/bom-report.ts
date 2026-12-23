import type { Vulnerability } from '#lib/data/types.ts';
import { summarize } from '#lib/view/versions.ts';
import { mavenScheme } from '#lib/versions/maven.ts';
import { packageAliases } from '../../../stack.config.ts';
import type { BomContents } from './bom.ts';
import type { StackCatalog } from './catalog.ts';
import type { StackItem } from './items.ts';
import { libraryKey, type Library, type LibraryChecks } from './libraries.ts';
import {
	buildReport,
	compareRows,
	type LibraryRow,
	type StackData,
	type StackRow,
	type UnregisteredRow
} from './report.ts';

/**
 * BOM이 정하는 버전들의 취약점. 등록된 제품은 제품 화면의 표로, 나머지는 수집할 때 받은 OSV의 답으로 판정한다.
 * BOM에는 아티팩트가 천 개 넘게 있어서 그룹과 버전이 같은 것은 한 줄로 묶는다.
 */

/** 판정하는 곳에 따라 나눈 BOM의 내용. */
export type BomParts = {
	/** 등록된 제품. id는 아티팩트 이름이다. */
	products: StackItem[];
	/** 제품의 표로는 판정할 수 없어 OSV에 묻는 것. */
	libraries: Library[];
};

/** 본체와 함께 설치된다고 보고 이은 이름이다. 본체의 이름은 아니다. */
const isAlias = (name: string) => Object.hasOwn(packageAliases.maven ?? {}, name);

export function splitBom(contents: BomContents, catalog: Pick<StackCatalog, 'names' | 'members'>): BomParts {
	const names = catalog.names.maven ?? {};
	const members = catalog.members.maven ?? {};
	const slugOf = (table: Record<string, string>, name: string) =>
		Object.hasOwn(table, name) ? table[name] : undefined;
	/** BOM이 정한 본체의 버전. */
	const own = new Map<string, string>();
	for (const [name, { version }] of contents) {
		const slug = slugOf(names, name);
		if (slug && !isAlias(name)) own.set(slug, version);
	}

	const parts: BomParts = { products: [], libraries: [] };
	for (const [name, { version }] of contents) {
		const slug = slugOf(names, name);
		// 본체가 BOM에 따로 있으면 다른 이름으로 짐작하지 않는다. Tomcat처럼 본체가 Maven에 없는 제품만 그렇게 잇는다.
		if (slug && (!isAlias(name) || !own.has(slug))) {
			parts.products.push({
				id: name,
				origin: 'file',
				source: 'maven',
				name,
				slug,
				written: version,
				pin: { kind: 'version', version },
				files: []
			});
			continue;
		}
		// 기본 구성과 선택 모듈의 취약점은 같은 번호의 본체 줄에 이미 들어 있다.
		const owner = slugOf(members, name);
		if (owner && own.get(owner) === version) continue;
		parts.libraries.push({ source: 'maven', name, version });
	}
	return parts;
}

const groupOf = (name: string) => name.split(':')[0];
const unitOf = ({ name, version }: Pick<Library, 'name' | 'version'>) => `${groupOf(name)}\n${version}`;

const targetOf = (library: Library, checks: LibraryChecks): string | undefined => {
	const check = checks.get(libraryKey(library));
	return check?.status === 'affected' ? (check.safe ?? check.saferLine) : undefined;
};

/** 그룹과 버전이 같은 것끼리 묶는다. */
function unitsOf(libraries: Library[]): Map<string, Library[]> {
	const units = new Map<string, Library[]>();
	for (const library of libraries) {
		const unit = unitOf(library);
		const members = units.get(unit);
		if (members) members.push(library);
		else units.set(unit, [library]);
	}
	return units;
}

/**
 * 취약점이 있는 아티팩트들을 함께 옮길 버전. 하나라도 그 버전에서 확인되지 않으면 ask에 적고 권하지 않는다.
 */
function commonTarget(
	affected: Library[],
	checks: LibraryChecks
): { version?: string; ask: Library[] } {
	const none = { ask: [] };
	const [{ version: current }] = affected;
	let targets = affected.map((library) => targetOf(library, checks));
	// 더 높은 버전으로만 바뀌므로 끝난다. 아티팩트마다 한 번씩보다 많이 바뀌지 않는다.
	for (let round = 0; round <= affected.length; round++) {
		if (!targets.every((target) => target !== undefined)) return none;
		const version = targets.toSorted(mavenScheme.compare).at(-1) ?? current;
		const at = affected.map((library): Library => ({ ...library, version }));
		const pending = at.filter(
			(library, index) => targets[index] !== version && !checks.has(libraryKey(library))
		);
		if (pending.length) return { ask: pending };
		const statuses = at.map((library, index) =>
			targets[index] === version ? 'clean' : checks.get(libraryKey(library))?.status
		);
		if (statuses.every((status) => status === 'clean')) return { version, ask: [] };
		if (statuses.some((status) => status !== 'clean' && status !== 'affected')) return none;
		targets = at.map((library, index) =>
			statuses[index] === 'clean' ? version : targetOf(library, checks)
		);
	}
	return none;
}

/** 함께 옮길 버전을 정하려면 더 물어야 하는 것. 수집할 때 답이 다 모일 때까지 이어서 묻는다. */
export const librariesToAsk = (libraries: Library[], checks: LibraryChecks): Library[] =>
	[...unitsOf(libraries).values()].flatMap((members) => {
		const affected = members.filter(
			(library) => checks.get(libraryKey(library))?.status === 'affected'
		);
		return affected.length ? commonTarget(affected, checks).ask : [];
	});

/** 한 줄로 묶을 아티팩트들. 하나뿐이면 그 이름을, 여럿이면 `io.netty:*`처럼 적는다. */
const labelOf = (libraries: Library[]) =>
	libraries.length === 1 ? libraries[0].name : `${groupOf(libraries[0].name)}:*`;

function toRow(libraries: Library[], checks: LibraryChecks, target?: string): LibraryRow {
	const [{ version }] = libraries;
	const name = labelOf(libraries);
	const found = new Map<string, { vulnerability: Vulnerability; packages: string[] }>();
	for (const library of libraries) {
		const check = checks.get(libraryKey(library));
		for (const vulnerability of check?.status === 'affected' ? check.vulnerabilities : []) {
			const same = found.get(vulnerability.id);
			if (same) same.packages.push(library.name);
			else found.set(vulnerability.id, { vulnerability, packages: [library.name] });
		}
	}
	const vulnerabilities = [...found.values()].map(({ vulnerability }) => vulnerability);
	const sameLine = target && mavenScheme.line(target) === mavenScheme.line(version);
	return {
		ids: [`${name}@${version}`],
		name,
		version,
		ranges: [],
		library: { source: 'maven', name, version },
		stats: summarize(vulnerabilities),
		vulnerabilities,
		files: [],
		...(target ? (sameLine ? { safe: target } : { saferLine: target }) : {}),
		...(libraries.length > 1
			? { packages: new Map([...found].map(([id, { packages }]) => [id, packages])) }
			: {})
	};
}

export type BomReport = {
	rows: StackRow[];
	/** 확인하지 못한 아티팩트. */
	unchecked: UnregisteredRow[];
};

export function buildBomReport(
	{ products, libraries }: BomParts,
	data: StackData,
	catalog: Pick<StackCatalog, 'products'>,
	checks: LibraryChecks
): BomReport {
	const { rows, unknown } = buildReport(products, data, catalog);
	/** 같은 번호의 제품 줄이 이미 있는 그룹. 걸린 것이 없으면 줄을 따로 만들지 않는다. */
	const present = new Set(products.map(({ name, written }) => unitOf({ name, version: written })));
	const statusOf = (library: Library) => checks.get(libraryKey(library))?.status;
	for (const [unit, members] of unitsOf(libraries)) {
		const having = (status: ReturnType<typeof statusOf>) =>
			members.filter((library) => statusOf(library) === status);
		const affected = having('affected');
		if (affected.length) {
			rows.push(toRow(affected, checks, commonTarget(affected, checks).version));
			continue;
		}
		const clean = having('clean');
		// 답을 받지 못한 것이 섞여 있으면 묶음 전체에 취약점이 없다고 적지 않는다.
		const settled = clean.length + having('unlisted').length === members.length;
		if (clean.length && settled && !present.has(unit)) rows.push(toRow(clean, checks));
	}

	const unchecked = libraries.flatMap((library): UnregisteredRow[] => {
		const status = statusOf(library);
		if (status === 'affected' || status === 'clean') return [];
		return [
			{
				ids: [library.name],
				name: library.name,
				source: 'maven',
				written: library.version,
				files: [],
				library,
				reason: status === 'unlisted' ? 'unpublished' : 'failed'
			}
		];
	});
	return {
		rows: rows.toSorted(compareRows),
		unchecked: [
			...unknown.map(
				({ ids, name, written, files, reason }): UnregisteredRow => ({
					ids,
					name,
					source: 'maven',
					written,
					files,
					reason
				})
			),
			...unchecked
		]
	};
}
