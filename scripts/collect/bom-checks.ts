import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Vulnerability } from '#lib/data/types.ts';
import {
	readBomChecks,
	type ArtifactVersions,
	type BomChecksFile,
	type BomDetails,
	type BomVulnerabilities
} from '#lib/stack/bom-checks.ts';
import { librariesToAsk, splitBom } from '#lib/stack/bom-report.ts';
import { readBom, type BomFile } from '#lib/stack/bom.ts';
import type { StackCatalog } from '#lib/stack/catalog.ts';
import {
	libraryKey,
	type Library,
	type LibraryCheck,
	type LibraryChecks
} from '#lib/stack/libraries.ts';
import { checkLibraries, type StoredRecord } from '#lib/stack/osv.ts';

/**
 * BOM에 나온 것 가운데 등록되지 않은 아티팩트를 OSV에서 확인해 파일로 둔다.
 * 새 취약점은 옛 버전에도 생기므로 수집할 때마다 전부 다시 묻는다.
 */

/** 답을 받지 못한 것을 다시 묻는 횟수와 그 사이의 시간. */
const RETRIES = 2;
const RETRY_DELAY = 5_000;

/** 함께 옮길 버전을 정하려고 이어서 묻는 횟수. */
const MAX_ROUNDS = 4;

/** 한 번 받은 취약점 내용. 고쳐지지 않은 것은 다음 수집에서 다시 받지 않는다. */
const RECORDS_FILE = path.join(import.meta.dirname, '../../.cache/collect/osv-records.json');
/** 걸리지 않게 된 기록도 쌓이므로, 이만큼 모이면 처음부터 다시 받는다. */
const MAX_STORED = 1000;

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const sortedObject = <T>(entries: Iterable<[string, T]>): Record<string, T> =>
	Object.fromEntries([...entries].toSorted(([a], [b]) => byText(a, b)));

async function readJson<T>(file: string): Promise<T | undefined> {
	try {
		return JSON.parse(await readFile(file, 'utf8')) as T;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
		throw error;
	}
}

const jsonFiles = async (dir: string) =>
	(await readdir(dir).catch(() => [])).filter((name) => name.endsWith('.json'));

type Entry = { library: Library; check: LibraryCheck };

/** 확인한 버전이 같은 아티팩트는 함께 적는다. */
function encodeStatus(entries: Entry[], status: LibraryCheck['status']): ArtifactVersions {
	const versionsOf = new Map<string, string[]>();
	for (const { library, check } of entries) {
		if (check.status !== status) continue;
		versionsOf.set(library.name, [...(versionsOf.get(library.name) ?? []), library.version]);
	}
	const groups: ArtifactVersions = {};
	const found = new Map<string, string[]>();
	for (const [name, list] of [...versionsOf].toSorted(([a], [b]) => byText(a, b))) {
		const [group, artifact] = name.split(':');
		const versions = list.toSorted(byText);
		const same = [group, ...versions].join('\n');
		const artifacts = found.get(same);
		if (artifacts) artifacts.push(artifact);
		else {
			const first = [artifact];
			found.set(same, first);
			(groups[group] ??= []).push([first, versions]);
		}
	}
	return groups;
}

export function encodeChecks(entries: Entry[]): BomChecksFile {
	const affected = new Map<string, Map<string, BomChecksFile['affected'][string][string]>>();
	for (const { library, check } of entries) {
		if (check.status !== 'affected') continue;
		const versions = affected.get(library.name) ?? new Map();
		affected.set(library.name, versions);
		const { vulnerabilities, safe, saferLine } = check;
		versions.set(library.version, {
			ids: vulnerabilities.map(({ id }) => id),
			...(safe ? { safe } : {}),
			...(saferLine ? { saferLine } : {})
		});
	}
	return {
		clean: encodeStatus(entries, 'clean'),
		unlisted: encodeStatus(entries, 'unlisted'),
		failed: encodeStatus(entries, 'failed'),
		affected: sortedObject(
			[...affected].map(([name, versions]): [string, Record<string, { ids: string[] }>] => [
				name,
				sortedObject(versions)
			])
		)
	};
}

/** 목록에 쓰는 칸과 상세를 나눈다. 받아 온 것과 지난 파일에서 읽은 것의 칸 순서가 같아지게 새로 적는다. */
function divide(vulnerabilities: ReadonlyMap<string, ReadonlyMap<string, Vulnerability>>) {
	const listed: [string, BomVulnerabilities[string]][] = [];
	const details = new Map<string, [string, BomDetails[string]][]>();
	for (const [name, byId] of [...vulnerabilities].toSorted(([a], [b]) => byText(a, b))) {
		const sorted = [...byId.values()].toSorted((a, b) => byText(a.id, b.id));
		listed.push([
			name,
			sorted.map((each) => ({
				id: each.id,
				sourceId: each.sourceId,
				aliases: each.aliases,
				title: each.title,
				severity: each.severity,
				cvss: each.cvss,
				epss: each.epss,
				published: each.published,
				modified: each.modified,
				weaknesses: each.weaknesses,
				kev: each.kev,
				intervals: each.intervals,
				links: each.links
			}))
		]);
		const [group] = name.split(':');
		const inGroup = details.get(group) ?? [];
		details.set(group, inGroup);
		inGroup.push([
			name,
			Object.fromEntries(
				sorted.map(({ id, summary, references, exact }) => [id, { summary, references, exact }])
			)
		]);
	}
	return { listed: Object.fromEntries(listed), details };
}

/** 지난 수집의 결과. */
async function readPrevious(dir: string): Promise<LibraryChecks> {
	const vulnerabilities: BomVulnerabilities =
		(await readJson<BomVulnerabilities>(path.join(dir, 'vulnerabilities.json'))) ?? {};
	const details: BomDetails = {};
	for (const name of await jsonFiles(path.join(dir, 'details'))) {
		Object.assign(details, await readJson<BomDetails>(path.join(dir, 'details', name)));
	}
	const full = Object.fromEntries(
		Object.entries(vulnerabilities).map(([name, list]) => [
			name,
			list.map((each) => ({ ...each, ...details[name]?.[each.id] }))
		])
	);
	const checks = new Map<string, LibraryCheck>();
	for (const name of await jsonFiles(dir)) {
		if (name === 'vulnerabilities.json') continue;
		const file = await readJson<BomChecksFile>(path.join(dir, name));
		for (const [key, check] of file ? readBomChecks(file, full) : []) checks.set(key, check);
	}
	return checks;
}

type Ask = (libraries: Library[]) => Promise<LibraryChecks>;

const isUnanswered = (check: LibraryCheck | undefined) =>
	!check || check.status === 'failed' || (check.status === 'affected' && check.unsettled === true);

/** 다 받지 못한 것은 잠시 뒤 다시 묻는다. */
async function askAgain(ask: Ask, libraries: Library[], delay: number): Promise<LibraryChecks> {
	const checks = new Map<string, LibraryCheck>();
	let wanted = libraries;
	for (let attempt = 0; wanted.length && attempt <= RETRIES; attempt++) {
		if (attempt) await new Promise((resolve) => setTimeout(resolve, delay * attempt));
		for (const [key, check] of await ask(wanted)) checks.set(key, check);
		wanted = wanted.filter((library) => isUnanswered(checks.get(libraryKey(library))));
	}
	return checks;
}

const idsOf = (check: LibraryCheck) =>
	check.status === 'affected' ? check.vulnerabilities.map(({ id }) => id).join() : '';

/** 답을 받지 못한 것은 지난 결과로 채운다. 지난 결과도 없으면 확인하지 못한 것으로 남는다. */
function orPrevious(check: LibraryCheck, before: LibraryCheck | undefined): LibraryCheck {
	if (!before || before.status === 'failed' || !isUnanswered(check)) return check;
	if (check.status === 'failed') return before;
	// 걸린 취약점은 오늘 것이다. 그것이 그대로일 때만 지난 권장 버전을 쓴다.
	return before.status === 'affected' && idsOf(before) === idsOf(check) ? before : check;
}

/** 파일마다 그 계열에 필요한 결과. 함께 옮길 버전을 정하느라 더 물은 것도 넣는다. */
async function checkLines(
	lines: ReadonlyMap<string, Library[][]>,
	lookUp: (libraries: Library[]) => Promise<(library: Library) => LibraryCheck>
): Promise<Map<string, Map<string, Entry>>> {
	const entries = new Map([...lines.keys()].map((line) => [line, new Map<string, Entry>()]));
	let wanted = new Map([...lines].map(([line, versions]) => [line, versions.flat()]));
	for (let round = 0; round < MAX_ROUNDS; round++) {
		const asking = [...wanted.values()].flat();
		if (!asking.length) break;
		const checkOf = await lookUp(asking);
		for (const [line, libraries] of wanted) {
			for (const library of libraries) {
				entries.get(line)?.set(libraryKey(library), { library, check: checkOf(library) });
			}
		}
		wanted = new Map(
			[...lines].map(([line, versions]) => {
				const checks = new Map(
					[...(entries.get(line) ?? [])].map(([key, { check }]) => [key, check])
				);
				return [line, versions.flatMap((libraries) => librariesToAsk(libraries, checks))];
			})
		);
	}
	return entries;
}

export type BomCheckUpdate = {
	/** 확인한 아티팩트와 버전의 수. */
	checked: number;
	/** 답을 받지 못해 지난 결과를 그대로 둔 수. */
	kept: number;
	/** 지난 결과도 없어 확인하지 못한 것으로 둔 수. */
	failed: number;
};

/** dir은 BOM 파일(계열마다 하나)이 있는 폴더다. 결과는 그 아래 checks에 쓴다. */
export async function updateBomChecks(
	dir: string,
	catalog: Pick<StackCatalog, 'names' | 'members'>,
	enrich: (vulnerability: Vulnerability) => Vulnerability,
	ask: Ask,
	delay = RETRY_DELAY
): Promise<BomCheckUpdate> {
	const lines = new Map<string, Library[][]>();
	for (const name of (await jsonFiles(dir)).toSorted(byText)) {
		const file = await readJson<BomFile>(path.join(dir, name));
		if (!file) continue;
		const versions = file.versions.map((version) => readBom(file, version) ?? new Map());
		lines.set(
			name,
			versions.map((contents) => splitBom(contents, catalog).libraries)
		);
	}

	const target = path.join(dir, 'checks');
	const previous = await readPrevious(target);
	const checks = new Map<string, LibraryCheck>();
	let kept = 0;
	const entries = await checkLines(lines, async (libraries) => {
		const unknown = new Map(
			libraries
				.map((library) => [libraryKey(library), library] as const)
				.filter(([key]) => !checks.has(key))
		);
		const found = await askAgain(ask, [...unknown.values()], delay);
		for (const key of unknown.keys()) {
			const check = found.get(key) ?? { status: 'failed' };
			const settled = orPrevious(check, previous.get(key));
			if (settled !== check) kept++;
			checks.set(key, settled);
		}
		return (library) => checks.get(libraryKey(library)) ?? { status: 'failed' };
	});

	const vulnerabilities = new Map<string, Map<string, Vulnerability>>();
	for (const { library, check } of [...entries.values()].flatMap((line) => [...line.values()])) {
		if (check.status !== 'affected') continue;
		const byId = vulnerabilities.get(library.name) ?? new Map<string, Vulnerability>();
		vulnerabilities.set(library.name, byId);
		for (const each of check.vulnerabilities) if (!byId.has(each.id)) byId.set(each.id, enrich(each));
	}
	const { listed, details } = divide(vulnerabilities);

	const files = new Map<string, unknown>([
		['vulnerabilities.json', listed],
		...[...entries].map(([name, line]): [string, unknown] => [name, encodeChecks([...line.values()])]),
		...[...details].map(([group, names]): [string, unknown] => [
			`details/${group}.json`,
			Object.fromEntries(names)
		])
	]);
	await mkdir(path.join(target, 'details'), { recursive: true });
	for (const [name, value] of files) await writeFile(path.join(target, name), JSON.stringify(value));
	for (const name of await jsonFiles(path.join(target, 'details'))) {
		if (!files.has(`details/${name}`)) await rm(path.join(target, 'details', name));
	}

	const failed = [...checks.values()].filter(({ status }) => status === 'failed').length;
	return { checked: checks.size, kept, failed };
}

/** 받은 취약점 내용을 보관하면서 OSV에 묻는다. */
export async function createOsvAsk(): Promise<Ask> {
	const stored = await readJson<Record<string, StoredRecord>>(RECORDS_FILE).catch(() => undefined);
	const entries = Object.entries(stored ?? {});
	const records = new Map(entries.length < MAX_STORED ? entries : []);
	return async (libraries) => {
		const checks = await checkLibraries(libraries, records);
		await mkdir(path.dirname(RECORDS_FILE), { recursive: true });
		await writeFile(RECORDS_FILE, JSON.stringify(Object.fromEntries(records)));
		return checks;
	};
}
