import type { PackageData } from '#lib/data/types.ts';
import { fetchRecord } from './cve-list.ts';
import { recentStatements } from './ecosystems/db.ts';
import { request } from './http.ts';
import { searchNvd } from './nvd.ts';

/**
 * 제조사가 최근에 알린 CVE 번호. 수집 출처가 뒤처졌는지 보는 데만 쓴다(freshness.ts).
 * 표를 만들 때 읽는 출처와 다른 곳을 본다. 같은 출처를 읽으면 거기에 빠진 것을 똑같이 놓친다.
 */

const CVE = /CVE-\d{4}-\d+/g;
/** 공지에서 공개까지, 출처가 따라오기까지 걸리는 시간을 넉넉하게 덮는다. */
const WINDOW_DAYS = 90;

const text = async (url: string) => (await request(url)).text();

/** 피드에서 보안 공지 글의 주소만 고른다. 첫 링크는 사이트 자체의 주소다. */
export function postLinks(feed: string, prefix: string): string[] {
	const links = [...feed.matchAll(/<link>([^<]+)<\/link>/g)].map(([, link]) => link.trim());
	return links.filter((link) => link.startsWith(prefix));
}

/** Node.js 블로그의 보안 공지. 표는 security-wg 저장소의 목록으로 만든다. */
async function nodejs(): Promise<string[]> {
	const feed = await text('https://nodejs.org/en/feed/vulnerability.xml');
	const posts = postLinks(feed, 'https://nodejs.org/en/blog/vulnerability/');
	if (!posts.length) throw new Error('Node.js 보안 공지 피드에서 글을 찾지 못했다');
	const pages = await Promise.all(posts.map(text));
	return pages.flatMap((page) => page.match(CVE) ?? []);
}

/** Apache가 낸 Tomcat의 CVE 기록. 표는 tomcat.apache.org의 공지로 만든다. */
async function tomcat(since: Date): Promise<string[]> {
	const found = await searchNvd({
		sourceIdentifier: 'security@apache.org',
		keywordSearch: 'Apache Tomcat',
		pubStartDate: since.toISOString(),
		pubEndDate: new Date().toISOString()
	});
	const records = await Promise.all(found.map(({ id }) => fetchRecord(id)));
	return records.flatMap((record) =>
		record?.containers.cna.affected?.some(({ product }) => product?.trim() === 'Apache Tomcat')
			? [record.cveMetadata.cveId]
			: []
	);
}

/**
 * 공지를 표에 바로 반영하는 제품. 같은 자료를 읽지만, 새 글의 버전을 읽지 못해 표에 넣지 못한 번호가
 * 조용히 빠지지 않게 여기서 알린다.
 */
const stated = (name: string) => (since: Date) => recentStatements(name, since);

/** 대상 파일(`종류/주소 이름`)마다 최근 공지를 읽는 방법. */
export const ANNOUNCED: Record<string, (since: Date) => Promise<string[]>> = {
	'db/nodejs': nodejs,
	'db/tomcat': tomcat,
	'db/mongodb': stated('MongoDB'),
	'db/elasticsearch': stated('Elasticsearch'),
	'db/kafka': stated('Apache Kafka'),
	'db/rabbitmq': stated('RabbitMQ')
};

/** 알린 번호 가운데 표에 없는 것. */
export function absentFrom(ids: string[], data: PackageData): string[] {
	const known = new Set(
		[...data.vulnerabilities, ...data.related.flatMap((pkg) => pkg.vulnerabilities)].flatMap(
			({ id, aliases }) => [id, ...aliases]
		)
	);
	return [...new Set(ids)].filter((id) => !known.has(id)).sort();
}

/** 최근에 공개됐는데 표에 없는 번호. 아직 기록이 공개되지 않은 번호는 표에 넣을 수 없어 뺀다. */
export async function findAbsent(key: string, data: PackageData): Promise<string[]> {
	const since = new Date(Date.now() - WINDOW_DAYS * 86_400_000);
	const absent = absentFrom(await ANNOUNCED[key](since), data);
	const records = await Promise.all(absent.map(fetchRecord));
	return absent.filter((_, index) => {
		const meta = records[index]?.cveMetadata;
		return meta?.state === 'PUBLISHED' && new Date(meta.datePublished ?? 0) >= since;
	});
}
