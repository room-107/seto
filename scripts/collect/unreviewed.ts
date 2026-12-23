import type { EcosystemId, PackageData, Vulnerability } from '#lib/data/types.ts';
import { toCveIntervals } from '#lib/judge/cve-record.ts';
import { mentionMatcher, refersToPackage } from '#lib/judge/package-url.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import {
	CVSS_SEVERITIES,
	fetchRecord,
	pickMetric,
	recordMetrics,
	weaknessesOf,
	type CveAffected,
	type CveRecord
} from './cve-list.ts';
import type { EpssScores } from './epss.ts';
import { loadRecentCves } from './recent-cves.ts';
import { pickReferences } from './references.ts';
import { excerpt, firstSentence } from './text.ts';

/**
 * 출처(OSV, GitHub Advisory Database)가 아직 검토하지 않은 취약점.
 * CVE는 공개됐는데 출처가 패키지와 버전을 확인해 등록하기 전이면 패키지로 물어도 나오지 않는다.
 * 이때는 CVE 공식 기록이 이 패키지를 정확히 가리키고 버전 범위를 읽을 수 있을 때만, 기록의 범위를 그대로 옮긴다.
 * 출처가 등록하면 그 번호가 출처 쪽에서 오므로 여기서는 빠진다.
 */

export type UnreviewedQuery = {
	ecosystem: EcosystemId;
	name: string;
	scheme: VersionScheme;
	/** 출처에서 이미 받은 취약점. 같은 번호는 다시 넣지 않는다. */
	known: Vulnerability[];
	/** 지난 수집에서 넣었던 번호. 최근 목록에서 벗어나도 계속 확인한다. */
	carried: string[];
	epss: EpssScores;
};

const GHSA = /GHSA(?:-[0-9a-z]{4}){3}/gi;

/** 기록의 참고 링크에 적힌 GitHub 공지 번호. 출처가 그 번호로 이미 등록했는지 볼 때 쓴다. */
function advisoryIds(record: CveRecord): string[] {
	const urls = (record.containers.cna.references ?? []).map((reference) => reference.url);
	const ids = urls.flatMap((url) => url.match(GHSA) ?? []);
	return [...new Set(ids.map((id) => `GHSA${id.slice(4).toLowerCase()}`))].sort();
}

/**
 * 기록 하나를 취약점으로 바꾼다. 이 패키지의 것이 아니거나, 이미 아는 것이거나, 범위를 다 읽지 못하면 없다.
 * matches는 기록의 어느 항목이 이 패키지인지 가린다. 기본은 패키지 주소가 정확히 맞는 것이다.
 */
export function toUnreviewed(
	id: string,
	record: CveRecord | undefined,
	query: Omit<UnreviewedQuery, 'known' | 'carried'>,
	knownIds: ReadonlySet<string>,
	matches: (entry: CveAffected) => boolean = (entry) =>
		refersToPackage(entry, query.ecosystem, query.name)
): Vulnerability | undefined {
	if (!record || record.cveMetadata.state !== 'PUBLISHED') return undefined;
	const { cna } = record.containers;
	const entries = (cna.affected ?? []).filter(matches);
	if (!entries.length) return undefined;
	const aliases = advisoryIds(record);
	if (aliases.some((alias) => knownIds.has(alias))) return undefined;
	// 같은 범위를 커밋으로 한 번 더 적은 항목은 버전이 아니라서 읽지 않는다.
	const parsed = entries.map((entry) =>
		toCveIntervals(
			(entry.versions ?? []).filter((version) => version.versionType !== 'git'),
			query.scheme
		)
	);
	const unparsed = parsed.flatMap((result) => result.unparsed);
	const intervals = parsed.flatMap((result) => result.intervals);
	// 일부만 읽히면 범위가 실제보다 좁아진다. 다 읽힌 기록만 쓴다.
	if (unparsed.length || !intervals.length) {
		console.log(`${query.name}: ${id}는 버전 범위를 읽을 수 없어 넣지 않는다 ${unparsed.join(' ')}`);
		return undefined;
	}
	const metric = pickMetric(recordMetrics(record));
	const label = metric?.baseSeverity?.toUpperCase();
	const description = cna.descriptions?.find((item) => item.lang.startsWith('en'))?.value.trim();
	const links: Vulnerability['links'] = [
		{ kind: 'cve', url: `https://www.cve.org/CVERecord?id=${id}` },
		{ kind: 'nvd', url: `https://nvd.nist.gov/vuln/detail/${id}` }
	];
	return {
		id,
		sourceId: id,
		aliases,
		title: cna.title?.trim() || (description ? firstSentence(description) : id),
		summary: description ? excerpt(description) : undefined,
		severity: label && label in CVSS_SEVERITIES ? CVSS_SEVERITIES[label] : 'unknown',
		cvss: metric
			? { score: metric.baseScore, version: metric.version, vector: metric.vectorString }
			: undefined,
		epss: query.epss.get(id),
		published: record.cveMetadata.datePublished?.slice(0, 10) ?? '',
		modified: record.cveMetadata.dateUpdated?.slice(0, 10),
		weaknesses: weaknessesOf(cna),
		references: pickReferences(
			cna.references ?? [],
			links.map((link) => link.url)
		),
		intervals,
		links,
		unreviewed: true
	};
}

export async function loadUnreviewed(query: UnreviewedQuery): Promise<Vulnerability[]> {
	const knownIds = new Set(
		query.known.flatMap((vulnerability) => [
			vulnerability.id,
			vulnerability.sourceId,
			...vulnerability.aliases
		])
	);
	const mentions = mentionMatcher(query.ecosystem, query.name);
	const recent = (await loadRecentCves())
		.filter((cve) => cve.urls.some(mentions))
		.map((cve) => cve.id);
	const candidates = [...new Set([...query.carried, ...recent])].filter((id) => !knownIds.has(id));
	const built = await Promise.all(
		candidates.map(async (id) => toUnreviewed(id, await fetchRecord(id), query, knownIds))
	);
	return built.filter((vulnerability) => vulnerability !== undefined);
}

/** 지난 수집 결과에서 이 패키지에 보충해 넣었던 번호. main은 그 파일의 본체 이름이다. */
export function carriedIds(previous: PackageData | undefined, name: string, main: string): string[] {
	if (!previous) return [];
	const own = previous.vulnerabilities.filter(
		(vulnerability) => (vulnerability.package ?? main) === name
	);
	const related = previous.related.find((pkg) => pkg.name === name)?.vulnerabilities ?? [];
	return [...own, ...related]
		.filter((vulnerability) => vulnerability.unreviewed)
		.map((vulnerability) => vulnerability.id);
}
