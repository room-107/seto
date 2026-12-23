import type { Interval } from '#lib/data/types.ts';
import { inInterval } from '#lib/judge/affected.ts';
import { request, requestJson } from './http.ts';
import {
	beforeEach,
	plainVersions,
	type VendorStatement,
	type VendorStatements
} from './vendor-statement.ts';

/**
 * Elastic의 보안 공지(discuss.elastic.co). 글마다 `Affected Versions` 아래에 해당 버전을 글로 적는다.
 * 옛 글은 여러 제품의 취약점을 한 글에 이어 적었다. Elasticsearch에 해당하는 것만 읽는다.
 */

const FORUM = 'https://discuss.elastic.co';
const CATEGORY = `${FORUM}/c/announcements/security-announcements/31`;
/** 공지에 같이 나오는 제품. 한 줄에 여럿이면 앞에 나온 이름이 그 줄의 제품이다. */
const PRODUCTS =
	/elasticsearch(?:-hadoop| hadoop| enterprise search)|elasticsearch|kibana|logstash|\w*beats?\b|(?:elastic )?apm\b|fleet server|elastic agent|elastic defend|elastic endpoint|elastic endgame|elastic cloud|\bece\b|\beck\b|enterprise search|app search|workplace search|site search|elastic (?:maps|package|code|security)|elastic otel|elastic stack|elastic \w+(?: \w+)* connector/gi;

export type ElasticPost = { title: string; url: string; published: string; html: string };

const plain = (html: string) =>
	html
		.replace(/<(?:br|\/p|\/li|\/h\d|\/tr|\/div)[^>]*>/gi, '\n')
		.replace(/<[^>]+>/g, '')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&nbsp;|\u00a0/g, ' ')
		.replace(/&amp;/g, '&')
		.replace(/[ \t]+/g, ' ')
		.replace(/\s*\n\s*/g, '\n')
		.trim();

export function parseElasticFeed(xml: string): ElasticPost[] {
	return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => {
		const tag = (name: string) =>
			new RegExp(`<${name}>\\s*(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?\\s*</${name}>`).exec(
				item
			)?.[1] ?? '';
		return {
			title: plain(tag('title')),
			url: tag('link').trim(),
			published: new Date(tag('pubDate')).toISOString().slice(0, 10),
			html: tag('description').trim()
		};
	});
}

const V = String.raw`v?(\d+\.\d+(?:\.\d+)?)\b(?!\.x)`;
const START = String.raw`(?:(?:starting (?:from |with )?|from |on or after |after |between |>=? ?)?(?:and including )?${V},? ?)`;
const at = (source: string) => new RegExp(source, 'iy');

/** `9.0.0 up to and including 9.5.7`. */
const RANGE_WITH = at(
	String.raw`${START}(?:and )?(?:up )?(?:to |through )?(?:and )?(?:up to )?including ${V}`
);
/** `on or after 8.0.0 and before 8.8.2`. */
const RANGE_BELOW = at(
	String.raw`${START}(?:and )?(?:(?:up )?to,? but not including,?|before|prior to|<) ?${V}`
);
/** `7.0.0 up to 7.17.18`. 끝이 해당하는지는 고친 버전을 보고 가린다. */
const RANGE_TO = at(String.raw`${START}(?:and )?(?:up )?(?:to|through|-|–) ?${V}`);
const UP_WITH = at(
	String.raw`(?:(?:up )?to (?:and )?including|(?:before|prior to) and including|<=) ?${V}`
);
const UP_BELOW = at(String.raw`(?:before|prior to|<|up to,? but not including,?) ?${V}`);
const UP_TO = at(String.raw`(?:up to|through) ?${V}`);
const SINGLE = at(V);
/** `The 9.3 release line is affected up to and including 9.3.5`. */
const LINE_UP_TO = new RegExp(
	String.raw`^the (\d+\.\d+)(?:\.x)? release line is affected up to and including ${V}\.?$`,
	'i'
);
const FILLER = at(
	String.raw`[\s,;.:&]+|and\b|or\b|affects\b|as well as\b|all\b|versions?\b|the following\b|of\b|(?:are|is) (?:affected|vulnerable)(?: (?:by|to) this (?:flaw|issue))?`
);
/** `8.x:`, `7.x and 8.x:`, `8.17.x:`. */
const PREFIX = /^((?:(?:,| and|&)? ?\d+(?:\.\d+)?\.x)+):?\s*/i;
/** 해당하지 않는 버전이나 고친 버전을 설명하는 줄. */
const NOTE =
	/not affected|never affected|no fix is available|no longer maintained|^\*|^note:|should (?:upgrade|update)|^\(/i;

const next = (line: string) => {
	const parts = line.split('.').map(Number);
	return [...parts.slice(0, -1), (parts.at(-1) as number) + 1].join('.');
};
const firstOf = (line: string) => (line.includes('.') ? `${line}.0` : `${line}.0.0`);

/** 앞에 적은 넓은 범위에서 한 계열만 더 일찍 고쳤다고 덧붙인 것을 반영한다. */
function endLineAt(intervals: Interval[], line: string, last: string): Interval[] {
	const [first, after] = [firstOf(line), firstOf(next(line))];
	const spans = (interval: Interval) =>
		inInterval(first, interval, plainVersions) && inInterval(after, interval, plainVersions);
	if (!intervals.some(spans)) return [...intervals, { introduced: first, lastAffected: last }];
	return intervals.flatMap((interval) =>
		spans(interval)
			? [
					{ ...(interval.introduced ? { introduced: interval.introduced } : {}), lastAffected: last },
					{ ...interval, introduced: after }
				]
			: [interval]
	);
}

/** 한 줄이 적은 범위. 읽지 못한 글이 남으면 undefined다. */
function readLine(line: string, lines: string[], fixed: string[]): Interval[] | undefined {
	const intervals: Interval[] = [];
	const below: string[] = [];
	const upTo: string[] = [];
	const isFix = (version: string) => fixed.some((fix) => plainVersions.compare(fix, version) === 0);
	let position = 0;
	let every = false;
	const take = (pattern: RegExp) => {
		pattern.lastIndex = position;
		const match = pattern.exec(line);
		if (match) position = pattern.lastIndex;
		return match;
	};
	while (position < line.length) {
		let match: RegExpExecArray | null;
		if ((match = take(RANGE_WITH))) {
			intervals.push({ introduced: match[1], lastAffected: match[2] });
		} else if ((match = take(RANGE_BELOW))) {
			intervals.push({ introduced: match[1], fixed: match[2] });
		} else if ((match = take(RANGE_TO))) {
			intervals.push({
				introduced: match[1],
				...(isFix(match[2]) ? { fixed: match[2] } : { lastAffected: match[2] })
			});
		} else if ((match = take(UP_WITH))) upTo.push(match[1]);
		else if ((match = take(UP_BELOW))) below.push(match[1]);
		else if ((match = take(UP_TO))) (isFix(match[1]) ? below : upTo).push(match[1]);
		else if ((match = take(SINGLE))) {
			// `before 7.11.2 and 6.8.15`의 뒤 버전은 앞 버전과 같은 말을 받는다.
			if (below.length && !intervals.length) below.push(match[1]);
			else if (upTo.length && !intervals.length) upTo.push(match[1]);
			else intervals.push({ introduced: match[1], lastAffected: match[1] });
		} else if ((match = take(FILLER))) every ||= /^all$/i.test(match[0]);
		else return undefined;
	}
	if (lines.length) {
		// 앞에 적은 계열 안의 상한이다. 상한이 없으면 그 계열 전부다.
		const introduced = firstOf(lines[0]);
		const bounded = [
			...below.map((version) => ({ introduced, fixed: version })),
			...upTo.map((version) => ({ introduced, lastAffected: version }))
		];
		if (bounded.length || intervals.length) return [...bounded, ...intervals];
		return lines.map((item) => ({ introduced: firstOf(item), before: firstOf(next(item)) }));
	}
	intervals.push(...beforeEach(below), ...beforeEach(upTo, true));
	// 버전을 적지 않고 전부 해당한다고만 적은 옛 글은 고친 버전 앞까지다.
	if (!intervals.length && every && fixed.length) return beforeEach(fixed);
	return intervals;
}

const productsIn = (text: string) =>
	[...text.matchAll(PRODUCTS)].map(([name]) => name.toLowerCase());

/** 제목에 제품이 없거나 `Elastic Stack`뿐이면 버전을 적기 전의 설명에서 찾는다. */
function isAboutElasticsearch(heading: string, text: string): boolean {
	const named = productsIn(heading).filter((product) => product !== 'elastic stack');
	const intro = text.split(/^affected /im)[0];
	return (named.length ? named : productsIn(intro)).includes('elasticsearch');
}

type Read = { mentioned: boolean; intervals: Interval[]; unread?: string };

/** `Affected Versions` 아래의 줄들에서 Elasticsearch의 범위를 읽는다. */
export function readAffected(lines: string[], about: boolean, fixed: string[]): Read {
	let ours = about;
	let mentioned = false;
	let releaseLines: string[] = [];
	let intervals: Interval[] = [];
	for (const line of lines) {
		// `Elastic Stack monitoring`처럼 본문에 나오는 묶음 이름은 제품을 가리키지 않는다.
		const products = productsIn(line).filter((product) => product !== 'elastic stack');
		if (products.length && !NOTE.test(line)) {
			ours = products[0] === 'elasticsearch';
			releaseLines = [];
		}
		if (!ours || NOTE.test(line)) continue;
		// `Elasticsearch / ES|QL`처럼 제품과 기능만 적은 줄은 아래 줄들의 제목이다.
		if (products.length && !/\d\.\d|all versions/i.test(line)) continue;
		mentioned = true;
		const ended = LINE_UP_TO.exec(line);
		if (ended) {
			intervals = endLineAt(intervals, ended[1], ended[2]);
			continue;
		}
		const prefix = PREFIX.exec(line);
		if (prefix) releaseLines = [...prefix[1].matchAll(/(\d+(?:\.\d+)?)\.x/gi)].map(([, item]) => item);
		const rest = line
			.slice(prefix?.[0].length ?? 0)
			.replace(/(?:elasticsearch)?(?: ?x-pack)?(?: security)?/gi, '')
			.replace(/(\d+\.\d+\.\d+)-(?:alpha|beta|rc)\d+/gi, '$1')
			.trim();
		if (!rest) continue;
		const read = readLine(rest, releaseLines, fixed);
		if (!read) return { mentioned, intervals: [], unread: line.slice(0, 160) };
		intervals.push(...read);
	}
	return { mentioned, intervals };
}

const CVE = /CVE-\d{4}-\d{4,}/g;
const ESA = /\(?\b(ESA-\d{4}-[\w-]+)\)?/;
const AFFECTED = /^affected (?:products and )?versions?\s*:?\s*(.*)$/i;
const NEXT_SECTION =
	/^(?:affected conf|solutions?|severity|for users|elastic cloud serverless|remediations?|mitigations?|indicators|cvss|cve id|acknowledg)/i;
const FIXED = /(?:solutions?|remediations?)[^\n]*\n([\s\S]*?)(?=\n(?:for users|severity|cvss|cve id|elastic cloud serverless|indicators)|$)/i;

/** 글을 취약점마다 나눈다. `제목 (ESA-2019-14)`인 줄부터 다음 취약점이다. 첫 취약점은 글의 제목을 따른다. */
function sectionsOf(title: string, text: string): { heading: string; lines: string[] }[] {
	const sections = [{ heading: title, lines: [] as string[] }];
	for (const line of text.split('\n')) {
		if (line.length < 200 && /\(\s*ESA-\d{4}-\d+\s*\)\s*:?$/.test(line)) {
			const current = sections.at(-1) as (typeof sections)[number];
			if (current.lines.some((item) => /CVE-\d/.test(item))) {
				sections.push({ heading: line, lines: [] });
			} else current.heading = line;
			continue;
		}
		sections.at(-1)?.lines.push(line);
	}
	return sections;
}

/** 고친 버전. 뒤에 이어지는 다른 제품의 안내에도 버전이 나와서 처음 알리는 줄만 읽는다. */
function fixedVersions(section: string): string[] {
	const versionsOf = (line: string) => line.match(/\b\d+\.\d+\.\d+\b/g) ?? [];
	const line = section
		.split('\n')
		.find((item) => /resolved|fixed|upgrade|update/i.test(item) && versionsOf(item).length);
	return [...new Set(versionsOf(line ?? section))].sort(plainVersions.compare);
}

/** 글 하나가 Elasticsearch에 대해 적은 취약점. 다른 제품만의 글이면 없다. */
export function readElasticPost({ title, url, published, html }: ElasticPost): VendorStatement[] {
	return sectionsOf(title, plain(html)).flatMap(({ heading, lines }) => {
		const text = lines.join('\n');
		const labelled = lines.filter((line) => /^CVE IDs?\b/i.test(line)).join('\n');
		const ids = [...new Set((labelled.match(CVE) ?? `${heading}\n${text}`.match(CVE)) ?? [])];
		if (!ids.length) return [];
		const fixed = fixedVersions(FIXED.exec(text)?.[1] ?? '');
		const affected: string[] = [];
		let inside = false;
		for (const line of lines) {
			const start = AFFECTED.exec(line);
			if (start) {
				inside = true;
				if (start[1]) affected.push(start[1]);
			} else if (NEXT_SECTION.test(line)) inside = false;
			else if (inside) affected.push(line);
		}
		const about = isAboutElasticsearch(heading, text);
		const read = readAffected(affected, about, fixed);
		if (!read.mentioned && !(about && !affected.length)) return [];
		const unread = read.unread ?? (read.intervals.length ? undefined : '해당 버전을 적은 곳이 없다');
		return ids.map((id) => ({
			id,
			aliases: [ESA.exec(heading)?.[1] ?? ESA.exec(title)?.[1]].filter((esa) => esa !== undefined),
			url,
			published,
			intervals: read.intervals,
			fixed,
			...(unread ? { unread } : {})
		}));
	});
}

type TopicList = {
	topic_list: { topics: { id: number }[]; more_topics_url?: string };
};
type Topic = {
	title: string;
	slug: string;
	created_at: string;
	post_stream: { posts: { cooked: string }[] };
};

async function listTopics(): Promise<number[]> {
	const ids = new Set<number>();
	for (let page = 0; ; page++) {
		const { topic_list } = await requestJson<TopicList>(`${CATEGORY}.json?page=${page}`);
		for (const { id } of topic_list.topics) ids.add(id);
		if (!topic_list.more_topics_url || !topic_list.topics.length) return [...ids];
	}
}

const topicOf = (url: string) => Number(url.split('/').at(-1));

async function loadTopic(id: number): Promise<ElasticPost> {
	const topic = await requestJson<Topic>(`${FORUM}/t/${id}.json`);
	return {
		title: topic.title,
		url: `${FORUM}/t/${topic.slug}/${id}`,
		published: topic.created_at.slice(0, 10),
		html: topic.post_stream.posts[0].cooked
	};
}

/**
 * 공지 전부. 피드는 한 번에 25건의 본문을 주지만 쪽을 30건씩 넘겨서 쪽마다 5건이 빠진다.
 * 글 목록과 맞춰 보고 빠진 글만 하나씩 받는다.
 */
async function loadPosts(): Promise<ElasticPost[]> {
	const ids = await listTopics();
	const posts = new Map<number, ElasticPost>();
	for (let page = 0; ; page++) {
		const found = parseElasticFeed(await (await request(`${CATEGORY}.rss?page=${page}`)).text());
		if (!found.length) break;
		for (const post of found) posts.set(topicOf(post.url), post);
	}
	for (const id of ids) if (!posts.has(id)) posts.set(id, await loadTopic(id));
	return [...posts.values()];
}

async function load(): Promise<VendorStatements> {
	const posts = await loadPosts();
	const statements = new Map<string, VendorStatement>();
	for (const statement of posts.flatMap(readElasticPost)) {
		const known = statements.get(statement.id);
		// 같은 번호를 다른 글에서 다시 알리면 범위를 합친다.
		statements.set(
			statement.id,
			known
				? {
						...known,
						intervals: [...known.intervals, ...statement.intervals],
						fixed: [...new Set([...known.fixed, ...statement.fixed])],
						unread: known.unread ?? statement.unread
					}
				: statement
		);
	}
	const read = [...statements.values()].filter(({ unread }) => !unread).length;
	if (!read) throw new Error('Elastic 보안 공지에서 Elasticsearch의 해당 버전을 읽지 못했다');
	return statements;
}

let loading: Promise<VendorStatements> | undefined;

export function loadElasticAdvisories(): Promise<VendorStatements> {
	loading ??= load();
	return loading;
}
