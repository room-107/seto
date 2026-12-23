import type { Interval } from '#lib/data/types.ts';
import { inInterval } from '#lib/judge/affected.ts';
import { endedOn, type Lifecycle } from '#lib/judge/lifecycle.ts';
import { mavenScheme } from '#lib/versions/maven.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import { fetchRecord, type CveRecord } from './cve-list.ts';
import { request, requestJson } from './http.ts';
import { toVulnerabilities } from './osv-vulnerabilities.ts';
import { queryPackage } from './osv.ts';

/**
 * Apache Tomcat의 보안 공지. 계열마다 페이지가 하나고, 항목마다 번호와 해당 버전이 적혀 있다.
 * GitHub과 OSV는 Tomcat의 취약점을 tomcat, jasper 같은 여러 아티팩트에 나눠 올려서 아티팩트로 물으면
 * 절반 넘게 빠진다. 공지는 지원이 끝난 계열을 더 적지 않으므로 Apache가 쓴 CVE 기록의 범위를 합친다.
 * CVE 기록만으로는 옛 범위를 글로 제각각 적어 다 읽을 수 없다. 둘 다 말하지 않는 지원 종료 계열은
 * GitHub이 검토한 범위로 채운다. Apache가 평가하지 않은 것이지 해당하지 않는다는 뜻이 아니다.
 */

/** 배포된 버전 목록을 얻는 곳. 저장소의 태그에는 투표에서 떨어져 배포되지 않은 번호도 있다. */
export const TOMCAT_ARTIFACT = 'org.apache.tomcat.embed:tomcat-embed-core';

/** GitHub이 Tomcat 본체의 취약점을 나눠 올리는 아티팩트. */
const REVIEWED_ARTIFACTS = [
	TOMCAT_ARTIFACT,
	'org.apache.tomcat:tomcat-catalina',
	'org.apache.tomcat:tomcat'
];

/** 버전 목록에 있는 계열. */
const PAGES = [7, 8, 9, 10, 11].map((major) => `https://tomcat.apache.org/security-${major}.html`);
const SECTION = /<h3 id="(Fixed_in_Apache_Tomcat_[^"]*)">([\s\S]*?)(?=<h3 id=|$)/g;

/** 공지의 한 항목. affects는 `9.0.0.M14 to 9.0.124`처럼 적힌 글 그대로고, 적지 않은 항목도 있다. */
export type TomcatEntry = { id: string; affects?: string; url: string };

const CVE = /CVE-\d{4}-\d+/g;

const plain = (html: string) =>
	html
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

/**
 * `Fixed in Apache Tomcat` 아래의 항목만 읽는다. 그 밖의 절은 다른 제품의 취약점이다.
 * 항목은 굵은 제목과 번호가 든 문단으로 시작한다. 제목과 본문에는 `CVE-1의 수정이 불완전했다`처럼
 * 다른 취약점의 번호도 나오므로 제목 뒤의 번호만 읽는다. 해당 버전이 숫자로 시작하지 않으면
 * 다른 제품(OpenSSL, 리눅스 배포판의 패키지)의 버전이다.
 */
export function parseTomcatAdvisories(html: string, page: string): TomcatEntry[] {
	return [...html.matchAll(SECTION)].flatMap(([, anchor, section]) => {
		const items: { ids: string[]; affects?: string }[] = [];
		for (const [, paragraph] of section.matchAll(/<p>([\s\S]*?)<\/p>/g)) {
			const text = plain(paragraph);
			const affects = /^Affects:?\s*(.*)$/.exec(text)?.[1];
			const current = items.at(-1);
			if (affects !== undefined) {
				// 번호가 없는 항목의 버전이 앞 항목에 덮어써지지 않게 처음 것만 읽는다.
				if (current) current.affects ??= affects;
			} else if (paragraph.includes('<strong>')) {
				const ids = plain(paragraph.replace(/<strong>[\s\S]*?<\/strong>/g, ' ')).match(CVE);
				if (ids) items.push({ ids: [...new Set(ids)] });
			} else if (/additional references/.test(text)) {
				// 한 취약점을 나중에 여러 번호로 나눈 항목이다.
				current?.ids.push(...(text.match(CVE) ?? []));
			}
		}
		return items
			.filter(({ affects }) => affects === undefined || /^\d/.test(affects))
			.flatMap(({ ids, affects }) =>
				ids.map((id) => ({ id, affects, url: `${page}#${anchor}` }))
			);
	});
}

const VERSION = String.raw`(\d+(?:\.\d+)*)(\.x|[.-]?(?:M|RC)\d+)?`;
const RANGE = new RegExp(
	String.raw`^${VERSION}(?:\s*(?:to|-)\s*${VERSION})?(?=$|[\s,])\s*(,\s*(?:and\s+)?)?`
);

/** `7.0.x`의 7.0 다음 계열. */
function nextLine(line: string): string {
	const parts = line.split('.').map(Number);
	return [...parts.slice(0, -1), parts[parts.length - 1] + 1].join('.');
}

/**
 * 공지에 적힌 버전을 범위로 바꾼다. 표에는 정식 버전만 있으므로 시험판(M1, RC1)에서 시작하면 그
 * 정식 버전부터, 시험판에서 끝나면 그 정식 버전 앞까지다. 뒤에 글로 덧붙인 조건은 읽지 않는다.
 */
export function tomcatRanges(affects: string): Interval[] {
	const intervals: Interval[] = [];
	let rest = affects;
	for (;;) {
		const match = RANGE.exec(rest);
		if (!match) throw new Error(`Tomcat 공지의 버전 범위를 읽을 수 없다: ${affects}`);
		const [matched, introduced, startMark, end, endMark, comma] = match;
		const upper = end ?? introduced;
		const mark = end ? endMark : startMark;
		if (mark === '.x') intervals.push({ introduced, before: nextLine(upper) });
		else if (!mark) intervals.push({ introduced, lastAffected: upper });
		else if (upper !== introduced) intervals.push({ introduced, before: upper });
		if (!comma) return intervals;
		rest = rest.slice(matched.length);
	}
}

/** `9.x before 9.0.0.M12`에서 앞의 9.x만 읽지 않도록, 끝까지 버전과 이음말로만 된 글이다. */
const ONLY_VERSIONS = /^(?:[\d.,\s-]|\bto\b|\band\b|x\b|M\d|RC\d)+$/;

/** CVE 기록에 Apache가 적은 Tomcat의 범위. 글로 적어 읽을 수 없는 값은 건너뛴다. */
export function tomcatRecordRanges(record: CveRecord | undefined): Interval[] {
	return (record?.containers.cna.affected ?? [])
		.filter(({ product }) => product?.trim() === 'Apache Tomcat')
		.flatMap(({ versions }) => versions ?? [])
		.filter(({ status }) => !status || status === 'affected')
		.flatMap(({ version, lessThan, lessThanOrEqual }) => {
			const upper = lessThan ?? lessThanOrEqual;
			const text = upper ? `${version} to ${upper}` : (version ?? '');
			if (!ONLY_VERSIONS.test(text)) return [];
			try {
				const ranges = tomcatRanges(text);
				return lessThan
					? ranges.map(({ introduced }) => ({ introduced, before: lessThan }))
					: ranges;
			} catch {
				return [];
			}
		});
}

export type TomcatAdvisory = {
	id: string;
	/** 공지의 항목. GitHub에만 있는 번호에는 없다. */
	url?: string;
	/** Apache가 적은 범위. */
	ranges: Interval[];
	/** 지원이 끝났고 Apache가 범위를 적지 않은 계열. 이 계열만 reviewed로 판정한다. */
	gaps: string[];
	reviewed: Interval[];
};

/** GitHub이 검토한 범위. CVE 번호로 묶는다. */
async function reviewedRanges(): Promise<Map<string, Interval[]>> {
	const lists = await Promise.all(
		REVIEWED_ARTIFACTS.map(async (name) =>
			toVulnerabilities(await queryPackage('Maven', name), {
				matches: (pkg) => pkg.ecosystem === 'Maven' && pkg.name === name,
				scheme: mavenScheme,
				epss: new Map()
			})
		)
	);
	const byId = new Map<string, Interval[]>();
	for (const { id, aliases, intervals } of lists.flat()) {
		const cve = [id, ...aliases].find((value) => value.startsWith('CVE-'));
		if (cve) byId.set(cve, [...(byId.get(cve) ?? []), ...intervals]);
	}
	return byId;
}

/** `8.0.53`의 8.0. */
const lineOf = (version: string) => version.split('.').slice(0, 2).join('.');

/** 지원이 끝난 계열 가운데 Apache의 범위가 하나도 시작하지 않는 계열. */
export function unassessedLines(ranges: Interval[], ended: string[]): string[] {
	const assessed = new Set(ranges.map(({ introduced }) => lineOf(introduced ?? '')));
	return ended.filter((line) => !assessed.has(line));
}

let loading: Promise<TomcatAdvisory[]> | undefined;

async function load(): Promise<TomcatAdvisory[]> {
	const [pages, reviewed, cycles] = await Promise.all([
		Promise.all(
			PAGES.map(async (url) => {
				const entries = parseTomcatAdvisories(await (await request(url)).text(), url);
				if (!entries.length) throw new Error(`${url}: 공지를 읽지 못했다`);
				return entries;
			})
		),
		reviewedRanges(),
		requestJson<{ cycle: string; eol: string | boolean }[]>(
			'https://endoflife.date/api/tomcat.json'
		)
	]);
	// 7.0 계열은 `7`로만 적혀 있다.
	const lifecycle: Lifecycle = Object.fromEntries(
		cycles.map(({ cycle, eol }) => [cycle.includes('.') ? cycle : `${cycle}.0`, eol])
	);
	const today = new Date().toISOString().slice(0, 10);
	const ended = Object.keys(lifecycle).filter((line) => endedOn(line, lifecycle, today));
	const byId = Map.groupBy(pages.flat(), ({ id }) => id);
	return Promise.all(
		[...new Set([...byId.keys(), ...reviewed.keys()])].map(async (id) => {
			const entries = byId.get(id) ?? [];
			const ranges = [
				...entries.flatMap(({ affects }) => (affects ? tomcatRanges(affects) : [])),
				...tomcatRecordRanges(await fetchRecord(id))
			];
			return {
				id,
				url: entries.at(-1)?.url,
				ranges,
				gaps: unassessedLines(ranges, ended),
				reviewed: reviewed.get(id) ?? []
			};
		})
	);
}

export function loadTomcatAdvisories(): Promise<TomcatAdvisory[]> {
	loading ??= load();
	return loading;
}

export function isTomcatAffected(
	version: string,
	{ ranges, gaps, reviewed }: Pick<TomcatAdvisory, 'ranges' | 'gaps' | 'reviewed'>,
	scheme: VersionScheme
): boolean {
	return (
		ranges.some((range) => inInterval(version, range, scheme)) ||
		(gaps.includes(lineOf(version)) &&
			reviewed.some((range) => inInterval(version, range, mavenScheme)))
	);
}
