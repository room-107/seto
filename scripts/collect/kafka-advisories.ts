import type { Interval } from '#lib/data/types.ts';
import { request } from './http.ts';
import { plainVersions, type VendorStatement, type VendorStatements } from './vendor-statement.ts';

/**
 * Apache Kafka의 취약점 목록. 번호마다 표로 해당 버전과 고친 버전을 적는다. CVE 기록에는 버전을 글로 적어
 * 읽을 수 없거나, 같이 든 라이브러리(snappy)의 번호라서 Kafka가 없는 것이 있다.
 */

const PAGE = 'https://kafka.apache.org/community/cve-list/';
const SECTION = /<h2 id="?(CVE-\d{4}-\d+)"?[^>]*>([\s\S]*?)(?=<h2 |$)/g;
const ROW = /<tr>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>/g;
const RANGE = /^(\d+(?:\.\d+)+)(?:\s*(?:to|through|-|–)\s*(\d+(?:\.\d+)+))?$/;

/** `Apache Kafka Clients ( kafka-clients ) 2.8.0 through 3.9.1`처럼 버전 앞에 적은 구성 요소. */
const COMPONENT = /^Apache Kafka (Clients?|Connect API)(?: \([^)]*\))?\s*:?\s*/i;

const plain = (html: string) =>
	html
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

/** `0.11.0.0 through 4.1.2, 4.2.0 - 4.2.1, 4.3.0`. 읽지 못하는 글이 섞여 있으면 undefined다. */
export function kafkaRanges(affected: string): Interval[] | undefined {
	if (/^n\/?a$/i.test(affected)) return [];
	const ranges = affected
		.replace(/\.$/, '')
		.split(',')
		.map((part) => RANGE.exec(part.trim()));
	if (ranges.some((range) => !range)) return undefined;
	return (ranges as RegExpExecArray[]).map(([, introduced, last = introduced]) => ({
		introduced,
		lastAffected: last
	}));
}

export function parseKafkaAdvisories(html: string): VendorStatement[] {
	return [...html.matchAll(SECTION)].map(([, id, section]) => {
		const rows = new Map(
			[...section.matchAll(ROW)].map(([, label, value]) => [plain(label).toLowerCase(), plain(value)])
		);
		const cell = rows.get('versions affected') ?? '';
		const component = COMPONENT.exec(cell);
		const onlyClients = component?.[1].toLowerCase().startsWith('client') ?? false;
		const affected = cell.slice(component?.[0].length ?? 0);
		const intervals = onlyClients ? undefined : kafkaRanges(affected);
		const fixes = rows.get('fixed versions') ?? '';
		const announced = new Date(`${rows.get('issue announced')} UTC`);
		return {
			id,
			aliases: [],
			url: `${PAGE}#${id}`,
			...(Number.isNaN(announced.getTime())
				? {}
				: { published: announced.toISOString().slice(0, 10) }),
			intervals: intervals ?? [],
			// 고친 버전이 없으면 완화 방법이나 해당 버전을 다시 적어 둔다.
			fixed: (/^\d+(?:\.\d+)+(?=,| and|$)/.test(fixes)
				? (fixes.match(/\d+(?:\.\d+)+/g) ?? [])
				: []
			).sort(plainVersions.compare),
			...(intervals ? {} : { unread: cell || '해당 버전을 적은 곳이 없다' })
		};
	});
}

let loading: Promise<VendorStatements> | undefined;

export function loadKafkaAdvisories(): Promise<VendorStatements> {
	loading ??= (async () => {
		const statements = parseKafkaAdvisories(await (await request(PAGE)).text());
		if (!statements.some(({ intervals }) => intervals.length)) {
			throw new Error('Kafka 공식 목록에서 해당 버전을 읽지 못했다');
		}
		return new Map(statements.map((statement) => [statement.id, statement]));
	})();
	return loading;
}
