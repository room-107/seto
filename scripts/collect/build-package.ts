import type {
	PackageData,
	PackageSummary,
	RelatedPackage,
	VersionEntry,
	Vulnerability
} from '#lib/data/types.ts';
import { inInterval, isAffected } from '#lib/judge/affected.ts';
import { mergeBundled } from '#lib/judge/bundled.ts';
import { isLockstep } from '#lib/judge/lockstep.ts';
import { findSaferVersions } from '#lib/judge/safe.ts';
import { highestSeverity } from '#lib/severity.ts';
import type { Target } from '../../seto.config.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import type { Ecosystem, Release, ReleaseList } from './ecosystem.ts';
import type { CweNames } from './cwe.ts';
import type { EpssScores } from './epss.ts';
import type { KevCatalog } from './kev.ts';

/** 모든 패키지가 같이 쓰는 보조 자료. 실행마다 한 번 받는다. */
export type SharedSources = { epss: EpssScores; kev: KevCatalog; cweNames: CweNames };

/** 출처가 주지 않는 정보를 붙인다. 실제 공격 목록(KEV)은 CVE 번호로, 약점 이름은 CWE 번호로 찾는다. */
function enrich(vulnerability: Vulnerability, sources: SharedSources): Vulnerability {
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

function latestStable(rows: Row[], list: ReleaseList, scheme: VersionScheme): Row | undefined {
	const tagged = list.latest ? scheme.normalize(list.latest) : undefined;
	return (
		rows.find((row) => row.normalized === tagged) ??
		rows.find((row) => !scheme.isPrerelease(row.normalized))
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
	rows: Row[];
	latest?: Row;
	/** 판정에 쓰는 원래 기록. 저장할 때는 낱개 버전 목록을 줄인다. */
	vulnerabilities: Vulnerability[];
};

async function loadRelated(
	name: string,
	ecosystem: Ecosystem,
	sources: SharedSources
): Promise<BuiltRelated> {
	const [list, loaded] = await Promise.all([
		ecosystem.listReleases(name),
		ecosystem.loadVulnerabilities(name, sources.epss)
	]);
	const scheme = ecosystem.scheme(name);
	const rows = toRows(list, scheme);
	return {
		name,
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

export type BuiltPackage = { data: PackageData; summary: PackageSummary };

export async function buildPackage(
	target: Target,
	ecosystem: Ecosystem,
	sources: SharedSources
): Promise<BuiltPackage> {
	const scheme = ecosystem.scheme(target.name);
	const [list, loaded, loadedRelated] = await Promise.all([
		ecosystem.listReleases(target.name),
		ecosystem.loadVulnerabilities(target.name, sources.epss),
		Promise.all((target.related ?? []).map((name) => loadRelated(name, ecosystem, sources)))
	]);
	const own = loaded.map((vulnerability) => enrich(vulnerability, sources));
	const rows = toRows(list, scheme);
	const latest = latestStable(rows, list, scheme);
	if (!latest) throw new Error(`${target.name}: 정식 버전이 없다`);

	// 본체를 설치하면 버전 하나로 정해져 같이 설치되는 관련 패키지는 그 버전의 취약점을 본체 줄에 합친다.
	const bundled = loadedRelated.filter((pkg) => rows.some((row) => row.pinned?.[pkg.name]));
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

	const judged = rows.map((row) => ({
		...row,
		prerelease: scheme.isPrerelease(row.normalized),
		line: scheme.line(row.normalized),
		vulns: vulnsOf(row)
	}));
	const safer = findSaferVersions(
		judged.map((row) => ({
			version: row.normalized,
			line: row.line,
			prerelease: row.prerelease,
			affected: row.vulns.length > 0
		})),
		scheme
	);
	const displayOf = new Map(judged.map((row) => [row.normalized, row.version]));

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
			.map(({ pkg }) => [pkg.name, affectedIndexes(normalized, pkg.vulnerabilities, scheme)] as const)
			.filter(([, indexes]) => indexes.length > 0);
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
	const versions: VersionEntry[] = judged.map((row) => {
		const guide = safer.get(row.normalized);
		const relatedFor = relatedOf(row.normalized);
		return {
			version: row.version,
			released: row.released,
			...(row.prerelease ? { prerelease: true as const } : {}),
			line: row.line,
			vulns: row.vulns,
			...(guide?.safe ? { safe: displayOf.get(guide.safe) } : {}),
			...(guide?.saferLine ? { saferLine: displayOf.get(guide.saferLine) } : {}),
			...(relatedFor ? { related: relatedFor } : {})
		};
	});

	const slug = target.slug ?? target.name;
	const latestVulns = judged.find((row) => row.normalized === latest.normalized)?.vulns ?? [];
	const recent = vulnerabilities[0];
	return {
		data: {
			ecosystem: target.ecosystem,
			slug,
			name: target.name,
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
			name: target.name,
			role: target.role,
			icon: target.icon,
			latest: latest.version,
			latestReleased: latest.released,
			latestSeverity: highestSeverity(latestVulns.map((index) => vulnerabilities[index].severity)),
			latestCount: latestVulns.length,
			total: vulnerabilities.length,
			stableCount: judged.filter((row) => !row.prerelease).length,
			prereleaseCount: judged.filter((row) => row.prerelease).length,
			recent: recent ? { id: recent.id, published: recent.published } : undefined,
			ids: vulnerabilities.map((vulnerability) => [vulnerability.id, ...vulnerability.aliases]),
			related: {
				count: related.length,
				vulnerabilities: new Set(
					related.flatMap((pkg) => pkg.vulnerabilities.map((vulnerability) => vulnerability.id))
				).size
			},
			registryUrl: ecosystem.registryUrl(target.name)
		}
	};
}
