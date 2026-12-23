import type {
	PackageData,
	PackageSummary,
	RelatedPackage,
	VersionEntry,
	Vulnerability
} from '#lib/data/types.ts';
import { inInterval, isAffected } from '#lib/judge/affected.ts';
import { mergeBundled } from '#lib/judge/bundled.ts';
import { applyConfirmedFixes } from '#lib/judge/confirmed-fix.ts';
import { endedOn } from '#lib/judge/lifecycle.ts';
import { isLockstep } from '#lib/judge/lockstep.ts';
import { withSaferVersions } from '#lib/judge/safe.ts';
import { highestSeverity } from '#lib/severity.ts';
import type { Target } from '../../seto.config.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import type { Ecosystem, Release, ReleaseList } from './ecosystem.ts';
import type { CweNames } from './cwe.ts';
import { withFamily } from './family.ts';
import type { EpssScores } from './epss.ts';
import type { KevCatalog } from './kev.ts';
import { carriedIds, loadUnreviewed } from './unreviewed.ts';
import { foldSupplements, withVendorRanges } from './vendor-ranges.ts';
import { loadVendorSupplement } from './vendor-supplement.ts';

/** 모든 패키지가 같이 쓰는 보조 자료. 실행마다 한 번 받는다. */
export type SharedSources = { epss: EpssScores; kev: KevCatalog; cweNames: CweNames };

/** 한 패키지의 취약점. 출처가 아직 검토하지 않은 것은 CVE 공식 기록과 제조사 공지에서 보충한다. */
async function loadVulnerabilities(
	name: string,
	target: Target,
	ecosystem: Ecosystem,
	sources: SharedSources,
	previous: PackageData | undefined,
	releases: Promise<ReleaseList>
): Promise<Vulnerability[]> {
	const known = await ecosystem.loadVulnerabilities(
		name,
		sources.epss,
		previous?.vulnerabilities
	);
	// 데이터베이스와 언어는 처음부터 CVE 공식 기록이나 제조사 목록으로 만든다.
	if (target.ecosystem === 'db') return known;
	const scheme = ecosystem.scheme(name);
	const unreviewed = await loadUnreviewed({
		ecosystem: target.ecosystem,
		name,
		scheme,
		known,
		carried: carriedIds(previous, name, target.name),
		epss: sources.epss
	});
	const vendor = await loadVendorSupplement(
		target,
		name,
		scheme,
		[...known, ...unreviewed],
		sources.epss
	);
	const supplemented = unreviewed.length + vendor.length > 0;
	if (supplemented) {
		console.log(
			`${name}: 출처 검토 전인 취약점을 CVE 기록에서 ${unreviewed.length}건, 제조사 공지에서 ${vendor.length}건 보충`
		);
	}
	const all = supplemented
		? [...known, ...unreviewed, ...vendor].sort(
				(a, b) => b.published.localeCompare(a.published) || a.id.localeCompare(b.id)
			)
		: known;
	if (!target.vendor) return all;
	const published = (await releases).releases
		.map((release) => scheme.normalize(release.version))
		.filter((version) => version !== undefined);
	const ranged = await withVendorRanges(target, name, scheme, all, published);
	const fixes = name === target.name ? (target.github?.confirmedFixes ?? []) : [];
	const { vulnerabilities, unused } = applyConfirmedFixes(ranged, fixes, scheme);
	for (const { id } of unused) {
		// `::warning::`은 GitHub Actions가 실행 결과 첫 화면에 띄우는 표시다.
		console.warn(`::warning::${name}: ${id}의 confirmedFixes가 쓰이지 않았다. 출처를 보고 설정에서 지운다`);
	}
	return vulnerabilities;
}

/** 출처가 주지 않는 정보를 붙인다. 실제 공격 목록(KEV)은 CVE 번호로, 약점 이름은 CWE 번호로 찾는다. */
export function enrich(vulnerability: Vulnerability, sources: SharedSources): Vulnerability {
	const kev = vulnerability.id.startsWith('CVE-') ? sources.kev.get(vulnerability.id) : undefined;
	return {
		...vulnerability,
		...(kev ? { kev } : {}),
		weaknesses: vulnerability.weaknesses?.map((weakness) => ({
			...weakness,
			name: sources.cweNames.get(weakness.id)
		}))
	};
}

type Row = Release & { normalized: string };

function toRows(list: ReleaseList, scheme: VersionScheme): Row[] {
	const rows = new Map<string, Row>();
	for (const release of list.releases) {
		const normalized = scheme.normalize(release.version);
		if (normalized && !rows.has(normalized)) rows.set(normalized, { ...release, normalized });
	}
	return [...rows.values()].sort((a, b) => scheme.compare(b.normalized, a.normalized));
}

/** 저장소가 정한 최신 버전. 정해 주지 않으면 배포자가 거둬들이지 않은 가장 높은 정식 버전이다(go-sqlite3 v2.0.3). */
function latestStable(rows: Row[], list: ReleaseList, scheme: VersionScheme): Row | undefined {
	const tagged = list.latest ? scheme.normalize(list.latest) : undefined;
	const stable = rows.filter((row) => !scheme.isPrerelease(row.normalized));
	return (
		rows.find((row) => row.normalized === tagged) ?? stable.find((row) => !row.withdrawn) ?? stable[0]
	);
}

function affectedIndexes(
	normalized: string,
	vulnerabilities: Vulnerability[],
	scheme: VersionScheme
): number[] {
	return vulnerabilities.flatMap((vulnerability, index) =>
		isAffected(
			normalized,
			{ intervals: vulnerability.intervals, exact: vulnerability.exact ?? [] },
			scheme
		)
			? [index]
			: []
	);
}

type BuiltRelated = {
	name: string;
	releases: Release[];
	rows: Row[];
	latest?: Row;
	/** 판정에 쓰는 원래 기록. 저장할 때는 낱개 버전 목록을 줄인다. */
	vulnerabilities: Vulnerability[];
};

async function loadRelated(
	name: string,
	target: Target,
	ecosystem: Ecosystem,
	sources: SharedSources,
	previous: PackageData | undefined
): Promise<BuiltRelated> {
	const releases = ecosystem.listReleases(name);
	const [list, loaded] = await Promise.all([
		releases,
		loadVulnerabilities(name, target, ecosystem, sources, previous, releases)
	]);
	const scheme = ecosystem.scheme(name);
	const rows = toRows(list, scheme);
	return {
		name,
		releases: list.releases,
		rows,
		latest: latestStable(rows, list, scheme),
		vulnerabilities: loaded.map((vulnerability) => enrich(vulnerability, sources))
	};
}

/**
 * 출처가 영향받는 버전을 하나하나 나열한 목록은 판정에만 쓴다.
 * 저장할 때는 범위에 들지 않아 따로 보여줘야 하는 것만 남긴다.
 */
function withoutCoveredExact(vulnerability: Vulnerability, scheme: VersionScheme): Vulnerability {
	const loose = (vulnerability.exact ?? []).filter(
		(version) =>
			!vulnerability.intervals.some((interval) => inInterval(version, interval, scheme))
	);
	return { ...vulnerability, exact: loose.length ? loose : undefined };
}

/** 요약에서 설정이 정하는 값. 수집 결과와 상관없이 대상 목록만 보고 안다. */
export function described(
	target: Target
): Pick<PackageSummary, 'name' | 'role' | 'language' | 'icon' | 'packages' | 'bom'> {
	return {
		name: target.label ?? target.name,
		role: target.role,
		...(target.language ? { language: target.language } : {}),
		icon: target.icon,
		...(target.label
			? { packages: [target.name, ...(target.family ?? []), ...(target.related ?? [])] }
			: {}),
		...(target.bom ? { bom: true as const } : {})
	};
}

export type BuiltPackage = { data: PackageData; summary: PackageSummary };

/** previous는 지난 수집 결과다. 그때 보충해 넣은 취약점을 이번에도 확인하는 데 쓴다. */
export async function buildPackage(
	target: Target,
	ecosystem: Ecosystem,
	sources: SharedSources,
	previous?: PackageData
): Promise<BuiltPackage> {
	const scheme = ecosystem.scheme(target.name);
	const loadAll = (names: string[] = []) =>
		Promise.all(names.map((name) => loadRelated(name, target, ecosystem, sources, previous)));
	const releases = ecosystem.listReleases(target.name);
	const [ownList, loaded, lifecycle, loadedRelated, loadedFamily] = await Promise.all([
		releases,
		loadVulnerabilities(target.name, target, ecosystem, sources, previous, releases),
		ecosystem.endOfLife?.(target.name),
		loadAll(target.related),
		loadAll(target.family)
	]);
	const list = withFamily(target.name, ownList, loadedFamily, scheme);
	const rows = toRows(list, scheme);
	const [ownFolded, ...familyFolded] = foldSupplements(
		[loaded, ...loadedFamily.map((pkg) => pkg.vulnerabilities)],
		rows.map((row) => row.normalized).filter((version) => !scheme.isPrerelease(version)),
		scheme,
		target.vendor?.some((source) => source.kind === 'spring') ?? false
	);
	const own = ownFolded.map((vulnerability) => enrich(vulnerability, sources));
	const family = loadedFamily.map((pkg, index) => ({
		...pkg,
		vulnerabilities: familyFolded[index]
	}));
	const latest = latestStable(rows, list, scheme);
	if (!latest) throw new Error(`${target.name}: 정식 버전이 없다`);

	// 설치할 때 버전이 정해지는 의존성과 설정의 기본 구성만 본체 줄에 합친다.
	const bundled = [
		...loadedRelated.filter((pkg) => rows.some((row) => row.pinned?.[pkg.name])),
		...family
	];
	const merged = mergeBundled(own, bundled);
	const vulnerabilities = merged.all;
	function vulnsOf(row: Row): number[] {
		const found = new Set(affectedIndexes(row.normalized, own, scheme).map((index) => merged.own[index]));
		for (const pkg of bundled) {
			const pinned = scheme.normalize(row.pinned?.[pkg.name] ?? '');
			if (!pinned) continue;
			const positions = merged.bundled.get(pkg.name) ?? [];
			for (const index of affectedIndexes(pinned, pkg.vulnerabilities, scheme)) {
				found.add(positions[index]);
			}
		}
		return [...found].sort((a, b) => a - b);
	}

	// 지원이 끝난 계열. 목록보다 오래된 계열은 목록에 없어도 끝난 것으로 본다.
	const today = new Date().toISOString().slice(0, 10);
	const listed = lifecycle
		? rows.filter((row) => scheme.line(row.normalized) in lifecycle).map((row) => row.normalized)
		: [];
	const oldestListed = listed.reduce<string | undefined>(
		(oldest, version) => (oldest && scheme.compare(oldest, version) <= 0 ? oldest : version),
		undefined
	);
	function eolOf(normalized: string): string | true | undefined {
		if (!lifecycle || !oldestListed) return undefined;
		const line = scheme.line(normalized);
		if (line in lifecycle) return endedOn(line, lifecycle, today);
		return scheme.compare(normalized, oldestListed) < 0 ? true : undefined;
	}

	const judged = rows.map((row) => ({
		...row,
		prerelease: scheme.isPrerelease(row.normalized),
		line: scheme.line(row.normalized),
		vulns: vulnsOf(row),
		eol: eolOf(row.normalized)
	}));

	// 같은 번호로 함께 배포되는 관련 패키지는 본체의 같은 번호 줄에 그 패키지의 취약점을 따로 단다.
	const mainStable = new Set(judged.filter((row) => !row.prerelease).map((row) => row.normalized));
	const separate = loadedRelated.filter((pkg) => !bundled.includes(pkg));
	const lockstep = new Map(
		separate
			.filter((pkg) =>
				isLockstep(
					pkg.rows.filter((row) => !scheme.isPrerelease(row.normalized)).map((row) => row.normalized),
					mainStable
				)
			)
			.map((pkg) => [pkg.name, { pkg, published: new Set(pkg.rows.map((row) => row.normalized)) }])
	);
	function relatedOf(normalized: string): Record<string, number[]> | undefined {
		const found = [...lockstep.values()]
			.filter(({ published }) => published.has(normalized))
			.map(({ pkg }) => [pkg.name, affectedIndexes(normalized, pkg.vulnerabilities, scheme)] as const);
		return found.length ? Object.fromEntries(found) : undefined;
	}
	const related: RelatedPackage[] = separate.map((pkg) => ({
		name: pkg.name,
		latest: pkg.latest?.version,
		latestCount: pkg.latest
			? affectedIndexes(pkg.latest.normalized, pkg.vulnerabilities, scheme).length
			: 0,
		...(lockstep.has(pkg.name) ? { lockstep: true as const } : {}),
		vulnerabilities: pkg.vulnerabilities.map((vulnerability) =>
			withoutCoveredExact(vulnerability, scheme)
		)
	}));
	const entries: VersionEntry[] = judged.map((row) => {
		const relatedFor = relatedOf(row.normalized);
		return {
			version: row.version,
			released: row.released,
			...(row.prerelease ? { prerelease: true as const } : {}),
			line: row.line,
			vulns: row.vulns,
			...(row.eol ? { eol: row.eol } : {}),
			...(row.withdrawn ? { withdrawn: true as const } : {}),
			...(relatedFor ? { related: relatedFor } : {})
		};
	});
	const versions = withSaferVersions(entries, latest.version, scheme);

	const slug = target.slug ?? target.name;
	const latestVulns = judged.find((row) => row.normalized === latest.normalized)?.vulns ?? [];
	const recent = vulnerabilities[0];
	// 같은 버전을 공유하는 선택 모듈은 번호 검색에서도 같은 페이지의 버전 표로 연결된다.
	const ids = new Map<string, Set<string>>();
	for (const { id, aliases } of [
		...vulnerabilities,
		...related.filter((pkg) => pkg.lockstep).flatMap((pkg) => pkg.vulnerabilities)
	]) {
		const group = ids.get(id) ?? new Set([id]);
		for (const alias of aliases) group.add(alias);
		ids.set(id, group);
	}
	return {
		data: {
			ecosystem: target.ecosystem,
			slug,
			name: target.label ?? target.name,
			versions,
			...(bundled.length ? { bundled: bundled.map((pkg) => pkg.name) } : {}),
			vulnerabilities: vulnerabilities.map((vulnerability) =>
				withoutCoveredExact(vulnerability, scheme)
			),
			related
		},
		summary: {
			ecosystem: target.ecosystem,
			slug,
			...described(target),
			latest: latest.version,
			latestReleased: latest.released,
			latestSeverity: highestSeverity(latestVulns.map((index) => vulnerabilities[index].severity)),
			latestCount: latestVulns.length,
			total: vulnerabilities.length,
			stableCount: judged.filter((row) => !row.prerelease).length,
			prereleaseCount: judged.filter((row) => row.prerelease).length,
			recent: recent ? { id: recent.id, published: recent.published } : undefined,
			ids: [...ids.values()].map((group) => [...group]),
			related: {
				count: related.length,
				vulnerabilities: new Set(
					related.flatMap((pkg) => pkg.vulnerabilities.map((vulnerability) => vulnerability.id))
				).size
			},
			...(target.db?.advisoryScope ? { advisoryScope: target.db.advisoryScope } : {}),
			registryUrl: ecosystem.registryUrl(target.name)
		}
	};
}
