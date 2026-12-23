import type { Vulnerability } from '#lib/data/types.ts';
import { inInterval } from '#lib/judge/affected.ts';
import type { OsvAffected, OsvEvent, OsvVulnerability } from '#lib/judge/osv.ts';
import type { SaferVersion } from '#lib/judge/safe.ts';
import { SCHEMES } from '#lib/versions/index.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import { toVulnerabilities } from '../../../scripts/collect/osv-vulnerabilities.ts';
import {
	libraryKey,
	type Library,
	type LibraryCheck,
	type LibraryChecks,
	type LibrarySource
} from './libraries.ts';
import { field, fieldsOf, listOf, textOf } from './parse.ts';

/**
 * 등록되지 않은 라이브러리를 OSV에 물어본다. 내 스택은 브라우저에서 바로 묻고 우리 서버는 거치지 않는다.
 * BOM에 적힌 것은 수집할 때 묻는다(scripts/collect/bom-checks.ts).
 * 1. 이름과 버전을 묶어 물으면 걸린 취약점의 번호가 온다
 * 2. 번호마다 내용을 받아 같은 취약점을 하나로 묶는다
 * 3. 걸린 것이 없으면 공개된 버전인지 확인한다. OSV는 모르는 이름에도 빈 답을 준다
 *
 * 하나라도 빠진 답은 그 라이브러리를 확인하지 못한 것으로 둔다.
 */

const OSV = 'https://api.osv.dev/v1';
const DEPS = 'https://api.deps.dev/v3alpha/versionbatch';
const PACKAGIST = 'https://packagist.org/packages';

const TIMEOUT = 15_000;
/** 한 번에 묻는 수. OSV는 1000개까지 받는다. */
const BATCH = 500;
/** 답이 길면 쪽을 나눠 온다. 끝없이 이어 받지 않는다. */
const MAX_PAGES = 20;
/** 한 번의 점검에서 내용을 받는 취약점 수. */
const MAX_RECORDS = 2000;
/** 출처마다 한꺼번에 보내는 요청 수. */
const PARALLEL = 24;
/** 권장 버전에도 취약점이 있으면 그다음 고친 버전을 보는 횟수. */
const SAFE_ROUNDS = 3;

const ECOSYSTEMS: Record<LibrarySource, { osv: string; deps?: string }> = {
	npm: { osv: 'npm', deps: 'NPM' },
	pypi: { osv: 'PyPI', deps: 'PYPI' },
	maven: { osv: 'Maven', deps: 'MAVEN' },
	go: { osv: 'Go', deps: 'GO' },
	rubygems: { osv: 'RubyGems', deps: 'RUBYGEMS' },
	nuget: { osv: 'NuGet', deps: 'NUGET' },
	crates: { osv: 'crates.io', deps: 'CARGO' },
	// deps.dev에 없어 Packagist에 직접 묻는다.
	packagist: { osv: 'Packagist' }
};

/** 보내는 글자가 단순한 형식이라 브라우저가 미리 묻는 요청(preflight)을 더 보내지 않는다. */
async function request(url: string, body?: unknown): Promise<Response> {
	return fetch(url, {
		...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
		credentials: 'omit',
		referrerPolicy: 'no-referrer',
		signal: AbortSignal.timeout(TIMEOUT)
	});
}

async function requestJson(url: string, body?: unknown): Promise<unknown> {
	const response = await request(url, body);
	if (!response.ok) throw new Error(`${response.status} ${url}`);
	return response.json();
}

function chunksOf<T>(list: readonly T[], size: number): T[][] {
	return Array.from({ length: Math.ceil(list.length / size) }, (_, index) =>
		list.slice(index * size, (index + 1) * size)
	);
}

/** 받은 목록을 여럿이 나눠 처리한다. 하나가 실패해도 나머지는 이어 간다. */
async function eachOf<T>(list: readonly T[], work: (item: T) => Promise<void>): Promise<void> {
	const queue = [...list];
	const run = async () => {
		for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
			await work(item).catch(() => undefined);
		}
	};
	await Promise.all(Array.from({ length: PARALLEL }, run));
}

/** 번호는 주소와 링크에 들어간다. */
const ID = /^[A-Za-z][A-Za-z0-9]*-[A-Za-z0-9._:-]{1,60}$/;

/** 걸린 취약점의 번호와, OSV가 그 기록을 마지막으로 고친 시각. */
type Hit = { id: string; modified: string };

/** 질문마다 걸린 취약점. 답이 빠졌거나 모양이 다르면 undefined다. */
async function findHits(queries: readonly Library[]): Promise<(Hit[] | undefined)[]> {
	const answers: (Hit[] | undefined)[] = queries.map(() => []);
	let asking = queries.map((query, index) => ({ query, index, token: '' }));
	for (let page = 0; asking.length; page++) {
		const next: typeof asking = [];
		if (page === MAX_PAGES) {
			for (const { index } of asking) answers[index] = undefined;
			break;
		}
		await eachOf(chunksOf(asking, BATCH), async (chunk) => {
			const answer = await requestJson(`${OSV}/querybatch`, {
				queries: chunk.map(({ query: { source, name, version }, token }) => ({
					package: { ecosystem: ECOSYSTEMS[source].osv, name },
					version,
					...(token ? { page_token: token } : {})
				}))
			}).catch(() => undefined);
			const results = listOf(field(answer, 'results'));
			chunk.forEach(({ query, index }, at) => {
				const result = results.length === chunk.length ? results[at] : undefined;
				const listed = field(result, 'vulns');
				const hits = listOf(listed).map((entry) => ({
					id: textOf(field(entry, 'id')) ?? '',
					modified: textOf(field(entry, 'modified')) ?? ''
				}));
				const readable =
					typeof result === 'object' &&
					result !== null &&
					(listed === undefined || Array.isArray(listed)) &&
					hits.every(({ id }) => ID.test(id));
				if (!readable) {
					answers[index] = undefined;
					return;
				}
				answers[index]?.push(...hits);
				const token = textOf(field(result, 'next_page_token'));
				if (token) next.push({ query, index, token });
			});
		});
		asking = next;
	}
	return answers;
}

const MAX_TEXT = 60_000;
const DATE = /^\d{4}-\d{2}-\d{2}/;

const listText = (value: unknown): string[] =>
	listOf(value).flatMap((entry) => textOf(entry) ?? []);
const textAt = (value: unknown, name: string) => textOf(field(value, name))?.slice(0, MAX_TEXT);
const dateAt = (value: unknown, name: string) => {
	const text = textAt(value, name);
	return text && DATE.test(text) ? text : undefined;
};

const EVENTS = ['introduced', 'fixed', 'last_affected', 'limit'] as const;

const readEvent = (event: unknown): OsvEvent =>
	Object.fromEntries(
		EVENTS.flatMap((name) => {
			const text = textAt(event, name);
			return text === undefined ? [] : [[name, text]];
		})
	);

function readAffected(affected: unknown): OsvAffected {
	const pkg = field(affected, 'package');
	const [name, ecosystem] = [textAt(pkg, 'name'), textAt(pkg, 'ecosystem')];
	const range = textAt(field(affected, 'database_specific'), 'last_known_affected_version_range');
	return {
		...(name && ecosystem ? { package: { name, ecosystem } } : {}),
		ranges: listOf(field(affected, 'ranges')).map((each) => ({
			type: textAt(each, 'type') ?? '',
			events: listOf(field(each, 'events')).map(readEvent)
		})),
		versions: listText(field(affected, 'versions')),
		...(range ? { database_specific: { last_known_affected_version_range: range } } : {})
	};
}

/** 쓰는 칸만 모양을 확인해 옮긴다. 달라고 한 번호의 기록이 아니면 undefined다. */
export function readRecord(value: unknown, id: string): OsvVulnerability | undefined {
	if (textOf(field(value, 'id')) !== id) return undefined;
	const extra = field(value, 'database_specific');
	return {
		id,
		summary: textAt(value, 'summary'),
		details: textAt(value, 'details'),
		aliases: listText(field(value, 'aliases')).filter((alias) => ID.test(alias)),
		published: dateAt(value, 'published'),
		modified: dateAt(value, 'modified'),
		withdrawn: textAt(value, 'withdrawn'),
		severity: listOf(field(value, 'severity')).map((each) => ({
			type: textAt(each, 'type') ?? '',
			score: textAt(each, 'score') ?? ''
		})),
		affected: listOf(field(value, 'affected')).map(readAffected),
		database_specific: {
			severity: textAt(extra, 'severity'),
			cwe_ids: listText(field(extra, 'cwe_ids'))
		},
		references: listOf(field(value, 'references')).flatMap((each) => {
			const url = textAt(each, 'url') ?? '';
			return /^https?:\/\//i.test(url) && URL.canParse(url)
				? [{ type: textAt(each, 'type') ?? '', url }]
				: [];
		})
	};
}

/** 받은 취약점 내용과, 받을 때 OSV가 답한 수정 시각. */
export type StoredRecord = { modified: string; record: OsvVulnerability };

/** 번호마다 받은 내용. */
type Records = Map<string, StoredRecord>;

/** 아직 받지 않았거나 그 뒤에 고쳐진 기록을 받아 넣는다. 받지 못한 번호는 비워 둔다. */
async function fetchRecords(
	answers: readonly (Hit[] | undefined)[],
	records: Records
): Promise<void> {
	const wanted = new Map<string, Hit>();
	for (const hit of answers.flatMap((hits) => hits ?? [])) {
		if (records.get(hit.id)?.modified === hit.modified) continue;
		records.delete(hit.id);
		wanted.set(hit.id, hit);
	}
	const within = [...wanted.values()].slice(0, Math.max(0, MAX_RECORDS - records.size));
	await eachOf(within, async ({ id, modified }) => {
		const record = readRecord(await requestJson(`${OSV}/vulns/${encodeURIComponent(id)}`), id);
		if (record) records.set(id, { modified, record });
	});
}

const plainName = (source: LibrarySource, name: string) =>
	source === 'pypi'
		? name.toLowerCase().replace(/[-_.]+/g, '-')
		: source === 'nuget' || source === 'packagist'
			? name.toLowerCase()
			: name;

/** 걸린 취약점의 내용. 받지 못한 것이 하나라도 있으면 undefined다. */
function readVulnerabilities(
	{ source, name }: Library,
	hits: readonly Hit[],
	records: Records
): Vulnerability[] | undefined {
	const found = hits.flatMap(({ id }) => records.get(id)?.record ?? []);
	const scheme = SCHEMES[source];
	if (found.length < hits.length || !scheme) return undefined;
	return toVulnerabilities(found, {
		matches: (pkg) =>
			pkg.ecosystem.split(':')[0] === ECOSYSTEMS[source].osv &&
			plainName(source, pkg.name) === plainName(source, name),
		scheme,
		epss: new Map()
	});
}

/** 지금 버전이 든 범위를 모두 벗어나는 버전. 고친 버전이 없는 취약점이 있으면 undefined다. */
function fixedIn(
	vulnerabilities: Vulnerability[],
	version: string,
	scheme: VersionScheme
): string | undefined {
	const current = scheme.normalize(version);
	if (!current) return undefined;
	const fixes = vulnerabilities.map(({ intervals }) =>
		intervals
			.filter((interval) => inInterval(current, interval, scheme))
			.flatMap(({ fixed }) => fixed ?? [])
			.toSorted(scheme.compare)
			.at(-1)
	);
	if (!fixes.every((fix) => fix !== undefined)) return undefined;
	const highest = fixes.toSorted(scheme.compare).at(-1);
	return highest && (scheme.isPrerelease(current) || !scheme.isPrerelease(highest))
		? highest
		: undefined;
}

function isSameLine({ source, version }: Library, other: string): boolean {
	const scheme = SCHEMES[source];
	const [a, b] = [version, other].map((each) => scheme?.normalize(each));
	return a !== undefined && b !== undefined && scheme?.line(a) === scheme?.line(b);
}

type Affected = Library & { vulnerabilities: Vulnerability[] };

/** 권장 버전. 답을 받지 못해 있는지 모르면 unsettled다. */
type Recommended = SaferVersion & { unsettled?: true };

/**
 * 걸린 취약점을 모두 고친 버전을 OSV에 다시 물어, 알려진 취약점이 없다고 답한 것만 권장 버전으로 적는다.
 * 그 버전에도 취약점이 있으면 그것을 고친 버전을 이어서 본다.
 */
async function findSafe(
	libraries: readonly Affected[],
	records: Records
): Promise<Map<string, Recommended>> {
	const safe = new Map<string, Recommended>();
	let trying = libraries.map((library) => ({
		library,
		at: library.version,
		found: library.vulnerabilities
	}));
	for (let round = 0; round < SAFE_ROUNDS && trying.length; round++) {
		const candidates = trying.flatMap(({ library, at, found }) => {
			const scheme = SCHEMES[library.source];
			const fixed = scheme && fixedIn(found, at, scheme);
			if (!fixed) return [];
			// Go의 버전에는 v가 붙는다.
			const version =
				library.version.startsWith('v') && !fixed.startsWith('v') ? `v${fixed}` : fixed;
			return [{ library, version }];
		});
		const answers = await findHits(
			candidates.map(({ library: { source, name }, version }) => ({ source, name, version }))
		);
		await fetchRecords(answers, records);
		trying = candidates.flatMap(({ library, version }, index) => {
			const hits = answers[index];
			const found = hits && readVulnerabilities(library, hits, records);
			if (!found) {
				safe.set(libraryKey(library), { unsettled: true });
				return [];
			}
			if (found.length) return [{ library, at: version, found }];
			safe.set(
				libraryKey(library),
				isSameLine(library, version) ? { safe: version } : { saferLine: version }
			);
			return [];
		});
	}
	return safe;
}

type Published = Map<string, boolean>;

/** `2.1`과 `2.1.0`이 같은 버전이고, 배포하는 쪽이 어느 쪽으로든 적는 곳. */
const LOOSE: ReadonlySet<LibrarySource> = new Set<LibrarySource>(['pypi', 'rubygems', 'packagist']);

/** 공개된 버전은 배포한 표기로만 찾는다. `2.1`로 적혀 있으면 `2.1.0`으로도 묻는다. */
function spellingsOf({ source, version }: Library): string[] {
	if (!LOOSE.has(source) || !/^\d+(?:\.\d+)?$/.test(version)) return [version];
	const missing = 3 - version.split('.').length;
	return Array.from({ length: missing + 1 }, (_, count) => version + '.0'.repeat(count));
}

async function askDepsDev(libraries: readonly Library[], published: Published): Promise<void> {
	const loose = new Set([...LOOSE].map((source) => ECOSYSTEMS[source].deps));
	/** 표기만 다른 같은 버전을 함께 물으면 답에는 그 가운데 하나만 적혀 온다. */
	const nameIn = (system = '', name = '', version = '') =>
		[system, name, loose.has(system) ? version.replace(/(?:\.0)+$/, '') : version].join('\n');
	const byName = new Map<string, Set<string>>();
	for (const library of libraries) {
		const name = nameIn(ECOSYSTEMS[library.source].deps, library.name, library.version);
		byName.set(name, (byName.get(name) ?? new Set()).add(libraryKey(library)));
	}
	const requests = libraries.flatMap((library) =>
		spellingsOf(library).map((version) => ({
			versionKey: { system: ECOSYSTEMS[library.source].deps, name: library.name, version }
		}))
	);
	let pageToken: string | undefined;
	for (let page = 0; page < MAX_PAGES && (page === 0 || pageToken); page++) {
		const answer = await requestJson(DEPS, { requests, ...(pageToken ? { pageToken } : {}) });
		for (const response of listOf(field(answer, 'responses'))) {
			const asked = field(field(response, 'request'), 'versionKey');
			const name = nameIn(textAt(asked, 'system'), textAt(asked, 'name'), textAt(asked, 'version'));
			const found = field(field(response, 'version'), 'versionKey') !== undefined;
			for (const key of byName.get(name) ?? []) {
				published.set(key, found || published.get(key) === true);
			}
		}
		pageToken = textAt(answer, 'nextPageToken');
	}
}

/** `주인/이름`. 주소에 들어가므로 모양이 다르면 묻지 않는다. */
const PACKAGIST_NAME = /^[a-z0-9][a-z0-9_.-]*\/[a-z0-9][a-z0-9_.-]*$/;

async function askPackagist(library: Library, published: Published): Promise<void> {
	const name = library.name.toLowerCase();
	const key = libraryKey(library);
	if (!PACKAGIST_NAME.test(name)) {
		published.set(key, false);
		return;
	}
	const response = await request(`${PACKAGIST}/${name}.json`);
	if (response.status === 404) published.set(key, false);
	if (!response.ok) return;
	const versions = fieldsOf(field(field(await response.json(), 'package'), 'versions'));
	const plain = { ...library, version: library.version.replace(/^v/i, '') };
	const listed = spellingsOf(plain).flatMap((version) => [version, `v${version}`]);
	published.set(
		key,
		listed.some((version) => Object.hasOwn(versions, version))
	);
}

/** 공개된 버전인지. 답을 받지 못한 것은 넣지 않는다. */
async function findPublished(libraries: readonly Library[]): Promise<Published> {
	const published: Published = new Map();
	const listed = libraries.filter(({ source }) => ECOSYSTEMS[source].deps);
	await Promise.all([
		eachOf(chunksOf(listed, BATCH), (chunk) => askDepsDev(chunk, published)),
		eachOf(
			libraries.filter(({ source }) => source === 'packagist'),
			(library) => askPackagist(library, published)
		)
	]);
	return published;
}

/**
 * 라이브러리마다 확인한 결과. 답을 다 받지 못한 것은 failed다.
 * 받은 취약점 내용은 records에 남는다. 다시 넘기면 그 뒤에 고쳐진 것만 새로 받는다.
 */
export async function checkLibraries(
	libraries: readonly Library[],
	records: Records = new Map()
): Promise<LibraryChecks> {
	const answers = await findHits(libraries);
	// 걸린 번호가 없는 것은 취약점 내용을 기다리지 않고 공개된 버전인지 묻는다.
	const asking = findPublished(libraries.filter((_, index) => answers[index]?.length === 0));
	await fetchRecords(answers, records);

	const checks = new Map<string, LibraryCheck>();
	const affected: Affected[] = [];
	const empty: Library[] = [];
	const withdrawn: Library[] = [];
	libraries.forEach((library, index) => {
		const hits = answers[index];
		const vulnerabilities = hits && readVulnerabilities(library, hits, records);
		if (!vulnerabilities) checks.set(libraryKey(library), { status: 'failed' });
		else if (vulnerabilities.length) affected.push({ ...library, vulnerabilities });
		else {
			empty.push(library);
			// 철회된 기록만 있던 것도 OSV가 아는 라이브러리지만, 그 버전이 있는지는 따로 확인한다.
			if (hits.length) withdrawn.push(library);
		}
	});

	const [safe, ...published] = await Promise.all([
		findSafe(affected, records),
		asking,
		findPublished(withdrawn)
	]);
	for (const library of empty) {
		const key = libraryKey(library);
		const found = published.map((each) => each.get(key)).find((each) => each !== undefined);
		checks.set(key, { status: found === undefined ? 'failed' : found ? 'clean' : 'unlisted' });
	}
	for (const library of affected) {
		checks.set(libraryKey(library), {
			status: 'affected',
			vulnerabilities: library.vulnerabilities,
			...safe.get(libraryKey(library))
		});
	}
	return checks;
}
