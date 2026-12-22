import type { Interval, KnownSeverity, Vulnerability } from '#lib/data/types.ts';
import { toCveIntervals, type CveVersion } from '#lib/judge/cve-record.ts';
import { dottedScheme } from '#lib/versions/dotted.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import { targets, type DbSource } from '../../../seto.config.ts';
import type { Ecosystem } from '../ecosystem.ts';
import { HttpError, requestJson } from '../http.ts';
import { searchNvd, type NvdCpeMatch, type NvdCve } from '../nvd.ts';
import { pickReferences } from '../references.ts';
import { excerpt, firstSentence } from '../text.ts';
import { queryVendorAdvisories } from '../vendor-advisories.ts';

/**
 * 데이터베이스·서버. CVE 번호는 NVD에서 찾고, 영향 버전은 CVE 공식 기록(cvelistV5)에서
 * 제조사가 적은 값을 쓴다. 제조사 값이 없는 옛 기록만 NVD의 분석 범위로 채운다.
 */

type CvssMetric = {
	version: string;
	baseScore: number;
	baseSeverity?: string;
	vectorString?: string;
};

type CveRecord = {
	cveMetadata: { cveId: string; state: string; datePublished?: string; dateUpdated?: string };
	containers: {
		cna: CveContainer;
		adp?: CveContainer[];
	};
};

type CveContainer = {
	title?: string;
	descriptions?: { lang: string; value: string }[];
	affected?: { vendor?: string; product?: string; versions?: CveVersion[] }[];
	metrics?: Record<string, unknown>[];
	references?: { url: string }[];
	problemTypes?: { descriptions?: { cweId?: string }[] }[];
};

const SERIES: Record<DbSource['series'], (parts: number[]) => string> = {
	major: ([major]) => String(major),
	minor: ([major, minor = 0]) => `${major}.${minor}`,
	postgresql: ([major, minor = 0]) => (major >= 10 ? String(major) : `${major}.${minor}`)
};

const CVSS_PRIORITY = ['4.0', '3.1', '3.0'];

const SEVERITY_LABELS: Record<string, KnownSeverity> = {
	CRITICAL: 'critical',
	HIGH: 'high',
	MEDIUM: 'moderate',
	LOW: 'low'
};

function sourceOf(name: string): DbSource {
	const source = targets.find((target) => target.ecosystem === 'db' && target.name === name)?.db;
	if (!source) throw new Error(`${name}: 설정에 db 항목이 없다`);
	return source;
}

function schemeOf(name: string): VersionScheme {
	return dottedScheme(SERIES[sourceOf(name).series]);
}

function recordUrl(id: string): string {
	const [, year, number] = id.split('-');
	return `https://raw.githubusercontent.com/CVEProject/cvelistV5/main/cves/${year}/${number.slice(0, -3) || '0'}xxx/${id}.json`;
}

async function fetchRecord(id: string): Promise<CveRecord | undefined> {
	try {
		return await requestJson<CveRecord>(recordUrl(id));
	} catch (error) {
		if (error instanceof HttpError && error.status === 404) return undefined;
		throw error;
	}
}

/** 기록에 든 CVSS를 제조사, 보강 기관 순으로 모은다. */
function recordMetrics(record: CveRecord): CvssMetric[] {
	return [record.containers.cna, ...(record.containers.adp ?? [])].flatMap((container) =>
		(container.metrics ?? []).flatMap((metric) =>
			Object.entries(metric)
				.filter(([key]) => key.startsWith('cvssV'))
				.map(([, value]) => value as CvssMetric)
		)
	);
}

function nvdMetrics(cve: NvdCve | undefined): CvssMetric[] {
	return Object.values(cve?.metrics ?? {}).flatMap((list) =>
		list
			.filter((item) => item.cvssData)
			.map((item) => ({
				...item.cvssData,
				baseSeverity: item.cvssData.baseSeverity ?? item.baseSeverity
			}))
	);
}

/** 4.0이 있으면 4.0, 없으면 3.x. 같은 방식이면 앞에 모은 출처가 우선이다. */
function pickMetric(metrics: CvssMetric[]): CvssMetric | undefined {
	for (const version of CVSS_PRIORITY) {
		const found = metrics.find(
			(metric) => metric.version === version && typeof metric.baseScore === 'number'
		);
		if (found) return found;
	}
	return undefined;
}

/** NVD가 분석한 CPE 범위. 제조사 기록에 버전이 없을 때만 쓴다. */
function nvdRanges(
	cve: NvdCve | undefined,
	source: DbSource,
	scheme: VersionScheme
): { intervals: Interval[]; exact: string[] } {
	const intervals: Interval[] = [];
	const exact: string[] = [];
	const prefixes = source.cpes.map((cpe) => `cpe:2.3:a:${cpe}:`);
	const matches = (cve?.configurations ?? [])
		.flatMap((configuration) => configuration.nodes)
		.flatMap((node) => node.cpeMatch ?? [])
		.filter(
			(match: NvdCpeMatch) =>
				match.vulnerable && prefixes.some((prefix) => match.criteria.startsWith(prefix))
		);
	for (const match of matches) {
		const start = match.versionStartIncluding ?? match.versionStartExcluding;
		const introduced = start ? scheme.normalize(start) : undefined;
		const fixed = match.versionEndExcluding ? scheme.normalize(match.versionEndExcluding) : undefined;
		const lastAffected = match.versionEndIncluding
			? scheme.normalize(match.versionEndIncluding)
			: undefined;
		if (fixed || lastAffected) {
			intervals.push({
				...(introduced ? { introduced } : {}),
				...(fixed ? { fixed } : {}),
				...(lastAffected ? { lastAffected } : {})
			});
		} else if (!start) {
			const [version, update] = match.criteria.split(':').slice(5, 7);
			const single = update === '*' || update === '-' ? scheme.normalize(version) : undefined;
			if (single) exact.push(single);
		}
	}
	return { intervals, exact: [...new Set(exact)] };
}

function weaknessesOf(container: CveContainer): Vulnerability['weaknesses'] {
	const ids = [
		...new Set(
			(container.problemTypes ?? [])
				.flatMap((type) => type.descriptions ?? [])
				.map((description) => description.cweId)
				.filter((id): id is string => id !== undefined && /^CWE-\d+$/.test(id))
		)
	];
	return ids.length ? ids.map((id) => ({ id })) : undefined;
}

type Built = { vulnerability?: Vulnerability; reason?: 'rejected' | 'other-product' | 'no-versions' };

function build(
	id: string,
	record: CveRecord | undefined,
	nvd: NvdCve | undefined,
	source: DbSource,
	scheme: VersionScheme,
	epss: Parameters<Ecosystem['loadVulnerabilities']>[1]
): Built {
	if (!record || record.cveMetadata.state !== 'PUBLISHED') return { reason: 'rejected' };
	const { cna } = record.containers;
	const names = source.products.map((product) => product.toLowerCase());
	const entries = (cna.affected ?? []).filter((entry) =>
		names.includes((entry.product ?? '').trim().toLowerCase())
	);
	let intervals = entries.flatMap(
		(entry) => toCveIntervals(entry.versions ?? [], scheme).intervals
	);
	let exact: string[] = [];
	let fromVendor = true;
	if (!intervals.length) {
		({ intervals, exact } = nvdRanges(nvd, source, scheme));
		fromVendor = false;
		if (!intervals.length && !exact.length) {
			return { reason: entries.length || nvd?.configurations?.length ? 'no-versions' : 'other-product' };
		}
	}
	const metric = pickMetric([...recordMetrics(record), ...nvdMetrics(nvd)]);
	const description = cna.descriptions?.find((item) => item.lang.startsWith('en'))?.value.trim();
	const advisory = (cna.references ?? []).find((reference) => {
		try {
			return new URL(reference.url).host === source.advisoryHost;
		} catch {
			return false;
		}
	});
	const label = metric?.baseSeverity?.toUpperCase();
	return {
		vulnerability: {
			id,
			sourceId: id,
			aliases: [],
			title: cna.title?.trim() || (description ? firstSentence(description) : id),
			summary: description ? excerpt(description) : undefined,
			severity: label && label in SEVERITY_LABELS ? SEVERITY_LABELS[label] : 'unknown',
			cvss: metric
				? { score: metric.baseScore, version: metric.version, vector: metric.vectorString }
				: undefined,
			epss: epss.get(id),
			published: record.cveMetadata.datePublished?.slice(0, 10) ?? '',
			modified: record.cveMetadata.dateUpdated?.slice(0, 10),
			weaknesses: weaknessesOf(cna),
			references: pickReferences(cna.references ?? [], advisory ? [advisory.url] : []),
			intervals,
			exact: exact.length ? exact : undefined,
			links: [
				...(advisory ? [{ kind: 'vendor' as const, url: advisory.url }] : []),
				{ kind: 'cve', url: `https://www.cve.org/CVERecord?id=${id}` },
				{ kind: fromVendor ? 'nvd' : 'nvdRanges', url: `https://nvd.nist.gov/vuln/detail/${id}` }
			]
		}
	};
}

type ReleaseData = { versions: Record<string, { name: string; date: string }> };

export const db: Ecosystem = {
	scheme: schemeOf,
	async listReleases(name) {
		const data = await requestJson<ReleaseData>(
			`https://raw.githubusercontent.com/endoflife-date/release-data/main/releases/${sourceOf(name).releases}.json`
		);
		return {
			releases: Object.values(data.versions).map((version) => ({
				version: version.name,
				released: version.date
			}))
		};
	},
	async loadVulnerabilities(name, epss) {
		const source = sourceOf(name);
		const scheme = schemeOf(name);
		const queries = [
			...source.cpes.map((cpe) => ({ virtualMatchString: `cpe:2.3:a:${cpe}` })),
			...source.cnas.map(({ source: sourceIdentifier, keyword }) => ({
				sourceIdentifier,
				...(keyword ? { keywordSearch: keyword } : {})
			}))
		];
		const found = new Map<string, NvdCve>();
		for (const query of queries) {
			for (const cve of await searchNvd(query)) found.set(cve.id, cve);
		}
		const built = await Promise.all(
			[...found.values()].map(async (nvd) =>
				build(nvd.id, await fetchRecord(nvd.id), nvd, source, scheme, epss)
			)
		);
		const skipped = built.filter((item) => item.reason === 'no-versions').length;
		if (skipped) console.log(`${name}: 버전 정보가 없어 뺀 CVE ${skipped}건`);
		return built
			.map((item) => item.vulnerability)
			.filter((vulnerability) => vulnerability !== undefined)
			.sort((a, b) => b.published.localeCompare(a.published) || a.id.localeCompare(b.id));
	},
	registryUrl: (name) => sourceOf(name).advisories,
	queryAffectedIds: (name, version) => queryVendorAdvisories(name, version, schemeOf(name))
};
