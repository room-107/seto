import type { Interval, KnownSeverity, Vulnerability } from '#lib/data/types.ts';
import { inInterval } from '#lib/judge/affected.ts';
import { toCveIntervals } from '#lib/judge/cve-record.ts';
import {
	addOmittedLines,
	intervalsOfLines,
	parseDotnetProduct,
	readDotnetAffected
} from '#lib/judge/dotnet.ts';
import { supportedOn, type Lifecycle } from '#lib/judge/lifecycle.ts';
import { redisRanges } from '#lib/judge/redis-ranges.ts';
import { introducedIn, startingAt } from '#lib/judge/rustsec.ts';
import { isOpenjdkAffected } from '#lib/judge/openjdk.ts';
import { toLineIntervals } from '#lib/judge/runs.ts';
import { supplementBelow } from '#lib/judge/supplement.ts';
import { dottedScheme } from '#lib/versions/dotted.ts';
import { jdkScheme } from '#lib/versions/jdk.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import { targets, type DbSource } from '../../../seto.config.ts';
import { ADOPTOPENJDK_RELEASES } from '../adoptopenjdk.ts';
import type { Ecosystem, Release } from '../ecosystem.ts';
import {
	CVSS_SEVERITIES,
	fetchRecord,
	isPublishedCve,
	pickMetric,
	recordMetrics,
	weaknessesOf,
	type CveContainer,
	type CveRecord,
	type CvssMetric
} from '../cve-list.ts';
import { loadDotnetAnnouncements, type Advisory } from '../dotnet-announcements.ts';
import { loadRepositoryAdvisories } from '../github-advisories.ts';
import { requestJson } from '../http.ts';
import { loadMariaDbAdvisories, MARIADB_CVES, mariaDbAffected } from '../mariadb-advisories.ts';
import { isNodeAffected, loadNodeCore, nodeRecordRanges } from '../node-core.ts';
import { searchNvd, type NvdCpeMatch, type NvdCve } from '../nvd.ts';
import { loadOpenjdkAdvisories, openjdkAdvisoryUrl } from '../openjdk.ts';
import { listOracleReleases, loadOracleDatabaseAdvisories, oracleDatabaseRanges } from '../oracle-database.ts';
import { asPhp, loadPhpChangelog } from '../php-advisories.ts';
import { loadRedisReleases, redisSecurityFixes } from '../redis-advisories.ts';
import { pickReferences } from '../references.ts';
import { fromReleaseFix } from '../release-fixes.ts';
import { isRubyAffected, loadRubyAdvisories } from '../ruby-advisories.ts';
import { loadRustsecAdvisories } from '../rustsec.ts';
import { excerpt, firstSentence } from '../text.ts';
import { isTomcatAffected, loadTomcatAdvisories, TOMCAT_ARTIFACT } from '../tomcat-advisories.ts';
import { fromGithubAdvisory } from '../vendor-supplement.ts';
import {
	isOutsideAdvisoryScope,
	knownVendorIds,
	queryVendorAdvisories
} from '../vendor-advisories.ts';
import { maven } from './maven.ts';

/**
 * 데이터베이스·서버. CVE 번호는 NVD에서 찾고, 영향 버전은 CVE 공식 기록(cvelistV5)에서
 * 제조사가 적은 값을 쓴다. 제조사 값이 없는 옛 기록만 NVD의 분석 범위로 채운다.
 */

const SERIES: Record<Exclude<DbSource['series'], 'jdk'>, (parts: number[]) => string> = {
	major: ([major]) => String(major),
	minor: ([major, minor = 0]) => `${major}.${minor}`,
	postgresql: ([major, minor = 0]) => (major >= 10 ? String(major) : `${major}.${minor}`),
	nodejs: ([major, minor = 0]) => (major >= 1 ? String(major) : `0.${minor}`),
	dotnet: ([major, minor = 0]) => (major >= 5 ? String(major) : `${major}.${minor}`)
};

function sourceOf(name: string): DbSource {
	const source = targets.find((target) => target.ecosystem === 'db' && target.name === name)?.db;
	if (!source) throw new Error(`${name}: 설정에 db 항목이 없다`);
	return source;
}

function schemeOf(name: string): VersionScheme {
	const source = sourceOf(name);
	if (source.series === 'jdk') return jdkScheme;
	return dottedScheme(SERIES[source.series], { stripPrerelease: source.prereleaseBounds });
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

/**
 * CVE 기록의 제목과 설명. 제목이 없으면 요약의 첫 문장을 제목으로 쓴다.
 * 요약과 같은 글에서 따야 화면이 제목과 요약이 겹치는 것을 알아본다(원문의 `*printf`가 요약에서는 printf다).
 */
function describe(id: string, cna: CveContainer | undefined): { title: string; description?: string } {
	const description = cna?.descriptions?.find((item) => item.lang.startsWith('en'))?.value.trim();
	const summary = description ? excerpt(description) : undefined;
	return { title: cna?.title?.trim() || (summary ? firstSentence(summary) : id), description };
}

/**
 * 제품 이름에 계열이 붙는 제품(.NET)의 범위. 번호를 낸 곳이 제조사면 그 기록이 말하는 제품이 전부다.
 * NuGet 패키지나 SDK만의 취약점에 NVD가 런타임 CPE를 붙여 두어도 따르지 않고, 제조사가 버전을
 * 적지 않은 계열만 NVD로 채운다. 기록에 아예 없는 계열은 제조사의 보안 공지로 채운다.
 * 다른 기관이 낸 번호(HTTP/2, Brotli)는 NVD의 분석 범위를 쓴다.
 */
function versionedRanges(
	record: CveRecord,
	nvd: NvdCve | undefined,
	source: DbSource,
	scheme: VersionScheme,
	lifecycle: Lifecycle,
	advisory?: Advisory
): Ranges | { reason: 'other-product' | 'no-versions' } {
	const affected = readDotnetAffected(record.containers.cna.affected ?? [], source.products, scheme);
	const { intervals, unstated } = affected;
	// NVD가 `2.1`처럼 계열만 적은 값은 2.1.0 하나로 읽히므로 세 자리 버전만 받는다.
	const analysed = nvdRanges(nvd, source, scheme);
	const exact = analysed.exact.filter((version) => version.split('.').length === 3);
	if (record.cveMetadata.assignerShortName !== 'microsoft') {
		if (!analysed.intervals.length && !exact.length) return { reason: 'other-product' };
		return { intervals: analysed.intervals, exact, fromVendor: false };
	}
	const filled = intervalsOfLines(analysed.intervals, unstated, scheme);
	const assessed = supportedOn(lifecycle, record.cveMetadata.datePublished?.slice(0, 10) ?? '');
	const older = supplementBelow(intervals, analysed.intervals, scheme, assessed);
	const vendor = addOmittedLines(affected, advisory?.intervals ?? [], scheme);
	const added = JSON.stringify(vendor) !== JSON.stringify(intervals);
	const found = [...vendor, ...filled, ...older.filter((item) => !filled.includes(item))];
	if (!found.length) {
		const named = (record.containers.cna.affected ?? []).some((entry) =>
			parseDotnetProduct(entry.product ?? '', source.products)
		);
		return { reason: named ? 'no-versions' : 'other-product' };
	}
	return {
		intervals: found,
		exact: exact.filter((version) => unstated.includes(scheme.line(version))),
		fromVendor: vendor.length > 0,
		reference: added ? advisory?.url : undefined
	};
}

type Ranges = {
	intervals: Interval[];
	exact: string[];
	fromVendor: boolean;
	/** 범위를 채운 보안 공지. */
	reference?: string;
};

/** 제품 이름이 설정과 같은 제품의 범위. */
function namedRanges(
	record: CveRecord,
	nvd: NvdCve | undefined,
	source: DbSource,
	scheme: VersionScheme,
	lifecycle: Lifecycle,
	advised: Advised | undefined,
	introduced: string | undefined
): Ranges | { reason: 'other-product' | 'no-versions' } {
	const affected = record.containers.cna.affected ?? [];
	const names = source.products.map((product) => product.toLowerCase());
	const otherVendor = (vendor: string | undefined) =>
		source.otherVendors?.includes((vendor ?? '').trim().toLowerCase());
	const entries = affected.filter((entry) =>
		names.includes((entry.product ?? '').trim().toLowerCase()) && !otherVendor(entry.vendor)
	);
	const isOtherProduct = affected.some((entry) =>
		otherVendor(entry.vendor) ||
		source.otherProducts?.includes((entry.product ?? '').trim().toLowerCase())
	);
	if (!entries.length && isOtherProduct) return { reason: 'other-product' };
	const intervals = entries.flatMap(
		(entry) =>
			toCveIntervals(entry.versions ?? [], scheme, {
				boundOpenToSeries: source.rangePolicy === 'series'
			}).intervals
	);
	const analysed = nvdRanges(nvd, source, scheme);
	if (source.rangePolicy === 'redis' && analysed.intervals.length) {
		return { intervals: redisRanges(intervals, analysed.intervals), exact: [], fromVendor: false };
	}
	if (intervals.length) {
		// 제조사가 평가하지 않은 옛 계열(공개 당시 지원이 끝난 계열)만 NVD의 분석 범위로 채운다.
		const assessed = supportedOn(lifecycle, record.cveMetadata.datePublished?.slice(0, 10) ?? '');
		const older = supplementBelow(
			intervals,
			analysed.intervals,
			scheme,
			assessed
		);
		return { intervals: [...intervals, ...older], exact: [], fromVendor: true };
	}
	// 기록에 제조사 값이 없으면 제조사가 저장소에 올린 보안 공지의 범위를 쓴다.
	if (advised?.intervals.length) return { intervals: advised.intervals, exact: [], fromVendor: true };
	const started = startingAt(analysed.intervals, introduced, scheme);
	if (!started.length && !analysed.exact.length) {
		return { reason: entries.length || nvd?.configurations?.length ? 'no-versions' : 'other-product' };
	}
	return { intervals: started, exact: analysed.exact, fromVendor: false };
}

type Built = { vulnerability?: Vulnerability; reason?: 'rejected' | 'other-product' | 'no-versions' };

function build(
	id: string,
	record: CveRecord | undefined,
	nvd: NvdCve | undefined,
	source: DbSource,
	scheme: VersionScheme,
	lifecycle: Lifecycle,
	epss: Parameters<Ecosystem['loadVulnerabilities']>[1],
	advised: Advised | undefined,
	introduced: string | undefined,
	advisories: ReadonlyMap<string, Advisory>
): Built {
	if (!record || record.cveMetadata.state !== 'PUBLISHED') return { reason: 'rejected' };
	const { cna } = record.containers;
	const ranges = source.versionedProducts
		? versionedRanges(record, nvd, source, scheme, lifecycle, advisories.get(id))
		: namedRanges(record, nvd, source, scheme, lifecycle, advised, introduced);
	if ('reason' in ranges) return { reason: ranges.reason };
	const { intervals, exact, fromVendor, reference: filledFrom } = ranges;
	const metric = pickMetric([...recordMetrics(record), ...nvdMetrics(nvd)]);
	const { title, description } = describe(id, cna);
	const prefix = source.advisoryHost.includes('/') ? source.advisoryHost : `${source.advisoryHost}/`;
	const reference = (cna.references ?? []).find((item) => {
		try {
			const { host, pathname } = new URL(item.url);
			return `${host}${pathname}`.startsWith(prefix);
		} catch {
			return false;
		}
	});
	const advisory = reference?.url ?? advised?.url;
	const label = metric?.baseSeverity?.toUpperCase();
	return {
		vulnerability: {
			id,
			sourceId: id,
			aliases: [],
			title,
			summary: description ? excerpt(description) : undefined,
			severity: label && label in CVSS_SEVERITIES ? CVSS_SEVERITIES[label] : 'unknown',
			cvss: metric
				? { score: metric.baseScore, version: metric.version, vector: metric.vectorString }
				: undefined,
			epss: epss.get(id),
			published: record.cveMetadata.datePublished?.slice(0, 10) ?? '',
			modified: record.cveMetadata.dateUpdated?.slice(0, 10),
			weaknesses: weaknessesOf(cna),
			references: pickReferences(
				cna.references ?? [],
				[advisory, filledFrom].filter((url) => url !== undefined)
			),
			intervals,
			exact: exact.length ? exact : undefined,
			links: [
				...(advisory ? [{ kind: 'vendor' as const, url: advisory }] : []),
				{ kind: 'cve', url: `https://www.cve.org/CVERecord?id=${id}` },
				{ kind: fromVendor ? 'nvd' : 'nvdRanges', url: `https://nvd.nist.gov/vuln/detail/${id}` }
			]
		}
	};
}

/** 제조사 GitHub 공지가 적은 범위와 공지 주소. */
type Advised = { intervals: Interval[]; url: string };

async function repositoryRanges(
	source: DbSource,
	scheme: VersionScheme
): Promise<Map<string, Advised>> {
	const ranges = new Map<string, Advised>();
	if (!source.repository) return ranges;
	const names = source.products.map((product) => product.toLowerCase());
	for (const advisory of await loadRepositoryAdvisories(source.repository)) {
		if (!advisory.cve_id || advisory.withdrawn_at) continue;
		const versions = (advisory.vulnerabilities ?? [])
			.filter((item) => names.includes(item.package?.name?.toLowerCase() ?? ''))
			.map((item) => ({ version: item.vulnerable_version_range ?? '', status: 'affected' }))
			.filter((entry) => entry.version);
		const { intervals } = toCveIntervals(versions, scheme);
		if (intervals.length) ranges.set(advisory.cve_id, { intervals, url: advisory.html_url });
	}
	return ranges;
}

/** RustSec이 적은 CVE별 시작 버전. */
async function introducedVersions(
	source: DbSource,
	scheme: VersionScheme
): Promise<Map<string, string | undefined>> {
	if (source.introducedFrom !== 'rustsec') return new Map();
	return new Map(
		(await loadRustsecAdvisories()).map((item) => [item.id, introducedIn(item, scheme)])
	);
}

const FEED_SEVERITIES: Record<string, KnownSeverity> = {
	critical: 'critical',
	high: 'high',
	medium: 'moderate',
	moderate: 'moderate',
	low: 'low'
};

/** CVSS 명세가 정한 점수 구간의 등급. https://www.first.org/cvss/specification-document */
function severityOfScore(score: number): KnownSeverity {
	if (score >= 9) return 'critical';
	if (score >= 7) return 'high';
	if (score >= 4) return 'moderate';
	return 'low';
}

/**
 * 버전마다 영향 여부를 알려 주는 목록의 한 항목. Node.js와 Ruby, OpenJDK가 이런 목록을 낸다.
 * 제목과 설명이 없는 목록(OpenJDK)은 CVE 기록에서 얻는다.
 */
type FeedItem = {
	id: string;
	aliases?: string[];
	title?: string;
	description?: string;
	severity?: string;
	score?: number;
	/** 목록이 적은 CVSS. CVE 기록에 CVSS가 없을 때만 쓴다. */
	cvss?: Vulnerability['cvss'];
	date?: string;
	url?: string;
	affects: (version: string) => boolean;
};

/** 목록에 아직 없는 Node.js 취약점. CVE 기록이 고친 버전까지 적은 것만 쓴다. */
async function unlistedNodeItems(
	source: DbSource,
	scheme: VersionScheme,
	listed: ReadonlySet<string>
): Promise<FeedItem[]> {
	const ids = new Set<string>();
	for (const { source: sourceIdentifier, keyword } of source.cnas) {
		const found = await searchNvd({
			sourceIdentifier,
			...(keyword ? { keywordSearch: keyword } : {})
		});
		for (const { id } of found) if (!listed.has(id)) ids.add(id);
	}
	const items = await Promise.all(
		[...ids].map(async (id): Promise<FeedItem | undefined> => {
			const record = await fetchRecord(id);
			const ranges = nodeRecordRanges(record, scheme);
			if (!ranges) return undefined;
			const urls = (record?.containers.cna.references ?? []).map((reference) => reference.url);
			return {
				id,
				url: urls.find((url) => url.startsWith(`https://${source.advisoryHost}/`)),
				affects: (version) => ranges.some((range) => inInterval(version, range, scheme))
			};
		})
	);
	const found = items.filter((item) => item !== undefined);
	if (found.length) {
		console.log(`Node.js: 목록에 아직 없는 취약점 ${found.length}건을 CVE 기록에서 보충`);
	}
	return found;
}

async function feedItems(
	source: DbSource,
	scheme: VersionScheme,
	name: string,
	releases: Release[]
): Promise<FeedItem[]> {
	if (source.feed === 'nodejs-core') {
		const entries = await loadNodeCore();
		const unnumbered = entries.filter((entry) => !entry.cve?.length).length;
		if (unnumbered) console.log(`${name}: CVE 번호가 없어 뺀 항목 ${unnumbered}건`);
		const listed = entries.flatMap((entry) =>
			(entry.cve ?? []).map((id) => ({
				id,
				title: entry.description?.trim() || id,
				description: entry.overview,
				severity: entry.severity,
				url: entry.ref,
				affects: (version: string) => isNodeAffected(version, entry)
			}))
		);
		return [...listed, ...(await unlistedNodeItems(source, scheme, new Set(listed.map(({ id }) => id))))];
	}
	if (source.feed === 'openjdk') {
		const released = new Map(releases.map((release) => [release.version, release.released]));
		return (await loadOpenjdkAdvisories()).map((entry) => ({
			id: entry.id,
			score: entry.cvss?.score,
			cvss: entry.cvss,
			date: entry.date,
			url: openjdkAdvisoryUrl(entry.date),
			affects: (version: string) =>
				isOpenjdkAffected({ version, released: released.get(version) ?? '' }, entry)
		}));
	}
	if (source.feed === 'mariadb') {
		return (await loadMariaDbAdvisories()).map((advisory) => ({
			id: advisory.id,
			score: advisory.score,
			date: advisory.date,
			url: MARIADB_CVES,
			affects: (version) => mariaDbAffected(version, advisory, scheme)
		}));
	}
	if (source.feed === 'tomcat') {
		return (await loadTomcatAdvisories()).map((advisory) => ({
			id: advisory.id,
			url: advisory.url,
			affects: (version) => isTomcatAffected(version, advisory, scheme)
		}));
	}
	if (source.feed === 'oracle-database') {
		return (await loadOracleDatabaseAdvisories()).map(({ id, url, versions }) => {
			const ranges = oracleDatabaseRanges(versions, scheme);
			return {
				id,
				url,
				affects: (version) => ranges.some((range) => inInterval(version, range, scheme))
			};
		});
	}
	return (await loadRubyAdvisories()).map((advisory) => ({
		id: advisory.id,
		aliases: advisory.aliases,
		title: advisory.title,
		description: advisory.description,
		score: advisory.cvss,
		date: advisory.date,
		url: advisory.url,
		affects: (version: string) => isRubyAffected(version, advisory, scheme)
	}));
}

/**
 * 제조사 쪽 목록으로 만든 취약점. 범위는 목록에서, CVSS와 약점 유형은 CVE 기록에서 얻는다.
 * 같은 번호가 여러 항목에 나오면 범위를 합친다.
 */
async function loadFromFeed(
	name: string,
	source: DbSource,
	scheme: VersionScheme,
	epss: Parameters<Ecosystem['loadVulnerabilities']>[1]
): Promise<Vulnerability[]> {
	const releases = (await db.listReleases(name)).releases
		.map((release) => ({ ...release, version: scheme.normalize(release.version) }))
		.filter((release): release is Release => release.version !== undefined)
		.sort((a, b) => scheme.compare(a.version, b.version));
	const byId = new Map<string, { item: FeedItem; intervals: Interval[] }>();
	for (const item of await feedItems(source, scheme, name, releases)) {
		const intervals = toLineIntervals(
			releases.map(({ version }) => ({
				version,
				line: scheme.line(version),
				affected: item.affects(version)
			}))
		);
		const known = byId.get(item.id);
		if (known) known.intervals.push(...intervals);
		else byId.set(item.id, { item, intervals });
	}
	const built = await Promise.all(
		[...byId.values()].map(async ({ item, intervals }): Promise<Vulnerability | undefined> => {
			if (!intervals.length) return undefined;
			const isCve = item.id.startsWith('CVE-');
			const record = isCve ? await fetchRecord(item.id) : undefined;
			const metric = record ? pickMetric(recordMetrics(record)) : undefined;
			const score = metric?.baseScore ?? item.score;
			const text = describe(item.id, record?.containers.cna);
			const summary = item.description ?? (item.title ? undefined : text.description);
			const label = metric?.baseSeverity?.toUpperCase();
			return {
				id: item.id,
				sourceId: item.id,
				aliases: item.aliases ?? [],
				title: item.title ?? text.title,
				summary: summary ? excerpt(summary) : undefined,
				severity:
					FEED_SEVERITIES[item.severity?.toLowerCase() ?? ''] ??
					(label && label in CVSS_SEVERITIES
						? CVSS_SEVERITIES[label]
						: score !== undefined
							? severityOfScore(score)
							: 'unknown'),
				cvss: metric
					? { score: metric.baseScore, version: metric.version, vector: metric.vectorString }
					: item.cvss,
				epss: epss.get(item.id),
				published: record?.cveMetadata.datePublished?.slice(0, 10) ?? item.date ?? '',
				modified: record?.cveMetadata.dateUpdated?.slice(0, 10),
				weaknesses: record ? weaknessesOf(record.containers.cna) : undefined,
				references: pickReferences(
					record?.containers.cna.references ?? [],
					item.url ? [item.url] : []
				),
				intervals,
				links: [
					...(item.url ? [{ kind: 'vendor' as const, url: item.url }] : []),
					...(isCve
						? [
								{ kind: 'cve' as const, url: `https://www.cve.org/CVERecord?id=${item.id}` },
								{ kind: 'nvd' as const, url: `https://nvd.nist.gov/vuln/detail/${item.id}` }
							]
						: [])
				]
			};
		})
	);
	return built
		.filter((vulnerability) => vulnerability !== undefined)
		.sort((a, b) => b.published.localeCompare(a.published) || a.id.localeCompare(b.id));
}

/** CVE 기록으로 찾을 수 없는 보안 수정. known에 있는 번호는 넣지 않는다. */
async function loadReleaseFixes(
	source: DbSource,
	scheme: VersionScheme,
	known: Vulnerability[],
	epss: Parameters<Ecosystem['loadVulnerabilities']>[1]
): Promise<Vulnerability[]> {
	if (!source.releaseFixes) return [];
	const ids = new Set(known.map(({ id }) => id));
	const advised =
		source.releaseFixes === 'php'
			? (await loadRepositoryAdvisories('php/php-src'))
					.filter(({ cve_id }) => !ids.has(cve_id ?? ''))
					.map((advisory) => fromGithubAdvisory(asPhp(advisory), 'php', scheme))
					.filter((vulnerability) => vulnerability !== undefined)
			: [];
	for (const { id } of advised) ids.add(id);
	const fixes =
		source.releaseFixes === 'php'
			? await loadPhpChangelog(scheme)
			: redisSecurityFixes(await loadRedisReleases(), scheme);
	const built = await Promise.all(
		fixes
			.filter(({ id }) => !ids.has(id))
			.map(async (fix) => {
				// Redis의 공개된 CVE가 표에 없으면 기록이 다른 제품을 가리킨 것이다.
				const elsewhere = source.releaseFixes === 'redis' && (await isPublishedCve(fix.id));
				return elsewhere ? undefined : fromReleaseFix(fix, scheme, epss);
			})
	);
	return [...advised, ...built.filter((vulnerability) => vulnerability !== undefined)];
}

type ReleaseData = { versions: Record<string, { name: string; date: string }> };

/** endoflife.date의 계열 목록. eol은 종료일이거나, 날짜 없이 끝났는지만 적은 참·거짓이다. */
type Cycle = { cycle: string | number; eol: string | boolean };

/** endoflife.date의 목록이 시작되기 전에 다른 이름으로 나온 버전. */
const EARLIER_RELEASES: Record<string, Release[]> = { 'eclipse-temurin': ADOPTOPENJDK_RELEASES };

async function endOfLife(name: string): Promise<Lifecycle> {
	const cycles = await requestJson<Cycle[]>(
		`https://endoflife.date/api/${sourceOf(name).releases}.json`
	);
	// 이전 이름으로만 나오고 이어지지 않은 계열(JDK 9, 10, 12~15)은 지원이 끝났다.
	const ended = (EARLIER_RELEASES[sourceOf(name).releases] ?? []).map(
		({ version }) => [schemeOf(name).line(version), true] as const
	);
	return Object.fromEntries([
		...ended,
		...cycles.map(({ cycle, eol }) => [String(cycle), eol] as const)
	]);
}

export const db: Ecosystem = {
	scheme: schemeOf,
	async listReleases(name) {
		const source = sourceOf(name);
		if (source.feed === 'oracle-database') return listOracleReleases();
		if (source.feed === 'tomcat') return maven.listReleases(TOMCAT_ARTIFACT);
		const product = source.releases;
		const data = await requestJson<ReleaseData>(
			`https://raw.githubusercontent.com/endoflife-date/release-data/main/releases/${product}.json`
		);
		return {
			releases: [
				...(EARLIER_RELEASES[product] ?? []),
				...Object.values(data.versions).map((version) => ({
					version: version.name,
					released: version.date
				}))
			]
		};
	},
	async loadVulnerabilities(name, epss) {
		const source = sourceOf(name);
		const scheme = schemeOf(name);
		if (source.feed) return loadFromFeed(name, source, scheme, epss);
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
		const lifecycle = await endOfLife(name);
		const advised = await repositoryRanges(source, scheme);
		const introduced = await introducedVersions(source, scheme);
		const advisories = source.announcements
			? await loadDotnetAnnouncements(source.announcements, scheme)
			: new Map<string, Advisory>();
		// 공지에만 있는 번호는 NVD 검색에 안 걸린 것이라, CVSS를 얻으려고 번호로 다시 찾는다.
		for (const id of advised.keys()) {
			if (found.has(id)) continue;
			for (const cve of await searchNvd({ cveId: id })) found.set(cve.id, cve);
		}
		const built = await Promise.all(
			[...found.keys()].map(async (id) =>
				build(
					id,
					await fetchRecord(id),
					found.get(id),
					source,
					scheme,
					lifecycle,
					epss,
					advised.get(id),
					introduced.get(id),
					advisories
				)
			)
		);
		const skipped = built.filter((item) => item.reason === 'no-versions').length;
		if (skipped) console.log(`${name}: 버전 정보가 없어 뺀 CVE ${skipped}건`);
		const known = built
			.map((item) => item.vulnerability)
			.filter((vulnerability) => vulnerability !== undefined);
		const added = await loadReleaseFixes(source, scheme, known, epss);
		if (added.length) console.log(`${name}: CVE 기록에 없는 취약점 ${added.length}건을 제조사 자료에서 보충`);
		return [...known, ...added]
			.sort((a, b) => b.published.localeCompare(a.published) || a.id.localeCompare(b.id));
	},
	endOfLife,
	registryUrl: (name) => sourceOf(name).advisories,
	queryAffectedIds: (name, version) => queryVendorAdvisories(name, version, schemeOf(name)),
	knownIds: knownVendorIds,
	outOfScope(name, id, version) {
		const scheme = schemeOf(name);
		return isOutsideAdvisoryScope(name, id, scheme.line(version), scheme);
	}
};
