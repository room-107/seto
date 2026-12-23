import type { Interval } from '#lib/data/types.ts';
import { fetchRecord } from './cve-list.ts';
import { request, requestJson } from './http.ts';
import { plainVersions, type VendorStatement, type VendorStatements } from './vendor-statement.ts';

/**
 * MongoDB의 보안 공지는 세 곳에 나뉘어 있다. 알림 목록은 해당 버전을, 이슈(jira.mongodb.org)는 계열마다
 * 고친 버전을 적는다. 공개하지 않은 이슈는 변경 기록(changelog)에서 고친 버전을 찾는다. 알림 목록은
 * CVE 기록과 같은 자료로 만들어 틀린 곳도 같으므로, 이슈의 수정 버전이 따로 확인하는 근거다.
 */

const ALERTS = 'https://www.mongodb.com/resources/products/alerts';
const ISSUE = 'https://jira.mongodb.org/browse/';
const BATCH = 50;

const plain = (html: string) =>
	html
		.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
		.replace(/<[^>]+>/g, ' ')
		.replace(/&[a-z#0-9]+;/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

const SERVER = /^(?:MongoDB(?: Enterprise)? )?Server$|^MongoDB$/i;
const CARD = /<strong>(\d\d)\/(\d\d)\/(\d{4})<\/strong>[\s\S]*?<strong>(CVE-\d{4}-\d+)<\/strong>([\s\S]*?)(?=<strong>\d\d\/\d\d\/\d{4}<\/strong>|$)/g;
const PRODUCT = />Affects:<\/div>\s*<p[^>]*>\s*<b>([^<]*)<\/b>[\s\S]*?>Versions:<\/div>\s*<p[^>]*>([\s\S]*?)<\/p>/g;
const VERSION = String.raw`(\d+(?:\.\d+)*(?:\.\*)?)\.?(?:-?(?:alpha|beta|rc)\d*)?`;
const AFFECTS = new RegExp(
	String.raw`^${VERSION}(?: affects (?:versions prior to ${VERSION}|${VERSION} and prior versions))?$`
);

/** `8.0 affects versions prior to 8.0.39`. 시작이 0이면 처음부터고, `4.2`나 `8.1.*`는 그 계열 전부다. */
export function readAlertRange(text: string): Interval | undefined {
	const match = AFFECTS.exec(text.trim());
	if (!match) return undefined;
	const [, from, fixed, last] = match;
	const start = from.replace('.*', '');
	const introduced = /^0(?:\.0)*$/.test(start) ? {} : { introduced: start };
	if (fixed) return { ...introduced, fixed: fixed.replace('.*', '') };
	const end = (last ?? from).replace('.*', '');
	const [major, minor, patch] = end.split('.').map(Number);
	const wholeLine = last ? last.endsWith('.*') : minor !== undefined && patch === undefined;
	return wholeLine
		? { ...introduced, before: `${major}.${minor + 1}` }
		: { ...introduced, lastAffected: end };
}

export function parseMongodbAlerts(html: string): VendorStatement[] {
	return [...html.matchAll(CARD)].flatMap(([, month, day, year, id, card]) => {
		const ranges = [...card.matchAll(PRODUCT)]
			.filter(([, product]) => SERVER.test(plain(product)))
			.flatMap(([, , versions]) =>
				versions
					.split(/<\/span>|<br\s*\/?>/)
					.map(plain)
					.filter((text) => text)
			);
		if (!ranges.length) return [];
		const intervals = ranges.map(readAlertRange);
		const unread = ranges.filter((_, index) => !intervals[index]);
		return [
			{
				id,
				aliases: [],
				url: /href="(https:\/\/jira\.mongodb\.org\/browse\/[^"]+)"/.exec(card)?.[1] ?? ALERTS,
				published: `${year}-${month}-${day}`,
				intervals: unread.length ? [] : (intervals as Interval[]),
				fixed: [],
				...(unread.length ? { unread: unread.join(', ') } : {})
			}
		];
	});
}

type Issue = { key: string; fields: { fixVersions?: { name: string }[] } };

/** 이슈마다 고친 버전. 시험판에서 고친 것은 정식 버전이 나오기 전이라 뺀다. 로그인해야 보이는 이슈는 없다. */
async function loadIssueFixes(keys: string[]): Promise<Map<string, string[]>> {
	const batches = Array.from({ length: Math.ceil(keys.length / BATCH) }, (_, index) =>
		keys.slice(index * BATCH, (index + 1) * BATCH)
	);
	const pages = await Promise.all(
		batches.map((batch) => {
			const params = new URLSearchParams({
				jql: `key in (${batch.join(',')})`,
				fields: 'fixVersions',
				maxResults: String(BATCH),
				validateQuery: 'false'
			});
			return requestJson<{ issues: Issue[] }>(
				`https://jira.mongodb.org/rest/api/2/search?${params}`
			);
		})
	);
	return new Map(
		pages
			.flatMap(({ issues }) => issues)
			.map(({ key, fields }) => [
				key,
				(fields.fixVersions ?? [])
					.map(({ name }) => name)
					.filter((name) => /^\d+\.\d+\.\d+$/.test(name))
			])
	);
}

const RELEASE = /<h2[^>]*>(?:<[^>]+>)*\s*(\d+\.\d+\.\d+) Changelog/g;

/** 변경 기록에서 이슈가 처음 고쳐진 버전. 한 계열의 기록이 한 페이지다. */
export function parseMongodbChangelog(html: string): Map<string, string[]> {
	const starts = [...html.matchAll(RELEASE)];
	const fixes = new Map<string, string[]>();
	starts.forEach((match, index) => {
		const section = html.slice(match.index, starts[index + 1]?.index);
		for (const key of new Set(section.match(/SERVER-\d+/g) ?? [])) {
			fixes.set(key, [...(fixes.get(key) ?? []), match[1]]);
		}
	});
	return fixes;
}

/** 변경 기록이 없는 계열의 주소는 목차로 넘어간다. 그 페이지에는 버전 제목이 없어 저절로 빠진다. */
async function loadChangelogFixes(lines: string[]): Promise<Map<string, string[]>> {
	const pages = await Promise.all(
		lines.map(async (line) =>
			parseMongodbChangelog(
				await (
					await request(`https://www.mongodb.com/docs/manual/release-notes/${line}-changelog/`)
				).text()
			)
		)
	);
	const fixes = new Map<string, string[]>();
	for (const [key, versions] of pages.flatMap((page) => [...page])) {
		fixes.set(key, [...(fixes.get(key) ?? []), ...versions]);
	}
	return fixes;
}

/** 번호마다 CVE 기록과 알림 목록이 가리키는 서버 이슈(SERVER-번호). 드라이버와 도구의 번호는 뺀다. */
async function issuesOf(ids: string[], alerts: VendorStatements): Promise<Map<string, string[]>> {
	const found = new Map<string, string[]>();
	await Promise.all(
		ids.map(async (id) => {
			const { affected = [], references = [] } = (await fetchRecord(id))?.containers.cna ?? {};
			const named = affected.some(({ product }) => SERVER.test(product?.trim() ?? ''));
			if (!named && !alerts.has(id)) return;
			const urls = [...references.map(({ url }) => url), alerts.get(id)?.url ?? ''];
			const keys = urls.flatMap((url) => /\b(SERVER-\d+)/.exec(url)?.[1] ?? []);
			if (keys.length) found.set(id, [...new Set(keys)]);
		})
	);
	return found;
}

/** ids는 NVD에서 찾은 MongoDB의 CVE다. lines는 지원 중인 계열이다. */
export async function loadMongodbAdvisories(
	ids: string[],
	lines: string[]
): Promise<VendorStatements> {
	const listed = parseMongodbAlerts(await (await request(ALERTS)).text());
	if (!listed.some(({ intervals }) => intervals.length)) {
		throw new Error('MongoDB 알림 목록에서 서버의 해당 버전을 읽지 못했다');
	}
	const alerts = new Map(listed.map((statement) => [statement.id, statement]));
	const issues = await issuesOf([...new Set([...ids, ...alerts.keys()])], alerts);
	const keys = [...new Set([...issues.values()].flat())].sort();
	const fixes = await loadIssueFixes(keys);
	if (!fixes.size) throw new Error('MongoDB 이슈에서 고친 버전을 읽지 못했다');
	const changelog = keys.some((key) => !fixes.get(key)?.length)
		? await loadChangelogFixes(lines)
		: new Map<string, string[]>();
	const statements = new Map<string, VendorStatement>(alerts);
	for (const [id, own] of issues) {
		const lineFixes = own.flatMap((key) => {
			const stated = fixes.get(key) ?? [];
			return stated.length ? stated : (changelog.get(key) ?? []);
		});
		const alert = alerts.get(id);
		const closed = own.filter((key) => !fixes.has(key) && !changelog.has(key));
		// 고친 버전을 비워 둔 이슈는 알림 목록의 범위로 충분하다. 볼 수 없는 이슈는 무엇을 적었는지 모른다.
		const reason = closed.length
			? `${closed}는 로그인해야 볼 수 있다`
			: alert
				? undefined
				: `${own}에 고친 정식 버전이 없다`;
		const unread = lineFixes.length ? undefined : (alert?.unread ?? reason);
		statements.set(id, {
			...(alert ?? { id, aliases: [], url: `${ISSUE}${own[0]}`, intervals: [], fixed: [] }),
			lineFixes: [...new Set(lineFixes)].sort(plainVersions.compare),
			...(unread ? { unread } : {})
		});
	}
	return statements;
}
