import type { PackageData, VersionEntry, Vulnerability } from '#lib/data/types.ts';
import { compareSeverity, highestSeverity, type SeverityLevel } from '#lib/severity.ts';
import type { PackageQuery, Sort, SortKey, VulnerabilityStatus } from './query.ts';
import { relatedAt } from './related.ts';

/** 표의 한 줄. 버전에 걸린 취약점에서 계산한 값을 함께 든다. */
export type VersionRow = {
	entry: VersionEntry;
	/** 최신순으로 매긴 순번. 버전 정렬에 쓴다. */
	rank: number;
	top: SeverityLevel;
	counts: Record<'critical' | 'high' | 'moderate' | 'low', number>;
	cvss?: number;
	epss?: number;
};

export type VulnerabilityStats = Pick<VersionRow, 'top' | 'counts' | 'cvss' | 'epss'>;

function highest(values: (number | undefined)[]): number | undefined {
	const present = values.filter((value) => value !== undefined);
	return present.length ? Math.max(...present) : undefined;
}

export function summarize(vulnerabilities: Vulnerability[]): VulnerabilityStats {
	const count = (level: SeverityLevel) =>
		vulnerabilities.filter((vulnerability) => vulnerability.severity === level).length;
	return {
		top: highestSeverity(vulnerabilities.map((vulnerability) => vulnerability.severity)),
		counts: {
			critical: count('critical'),
			high: count('high'),
			moderate: count('moderate'),
			low: count('low')
		},
		cvss: highest(vulnerabilities.map((vulnerability) => vulnerability.cvss?.score)),
		epss: highest(vulnerabilities.map((vulnerability) => vulnerability.epss?.probability))
	};
}

export function toRows(data: PackageData): VersionRow[] {
	return data.versions.map((entry, rank) => ({
		entry,
		rank,
		...summarize(entry.vulns.map((index) => data.vulnerabilities[index]))
	}));
}

/** 번호처럼 보이는 검색어는 취약점 번호로, 나머지는 버전으로 찾는다. */
export function isIdSearch(q: string): boolean {
	return /^(cve|ghsa|pysec|go-|rustsec|osv)/i.test(q) || /^\d{4}-/.test(q);
}

export function matchesId(vulnerability: Vulnerability, q: string): boolean {
	const needle = q.toLowerCase();
	return [vulnerability.id, vulnerability.sourceId, ...vulnerability.aliases].some((id) =>
		id.toLowerCase().includes(needle)
	);
}

type Filter = Pick<PackageQuery, 'q' | 'major' | 'pre' | 'eol'>;

/** 취약점 유무 말고 나머지 조건을 적용한다. 칩의 건수는 이 결과에서 센다. */
export function filterRows(rows: VersionRow[], data: PackageData, filter: Filter): VersionRow[] {
	const q = filter.q.trim();
	const byId = isIdSearch(q);
	const version = q.toLowerCase().replace(/^v/, '');
	return rows.filter(({ entry }) => {
		if (entry.prerelease && !filter.pre) return false;
		if (entry.eol && !filter.eol) return false;
		if (filter.major && entry.line !== filter.major) return false;
		if (!q) return true;
		if (byId) {
			return (
				entry.vulns.some((index) => matchesId(data.vulnerabilities[index], q)) ||
				relatedAt(data, entry).some(({ vulnerability }) => matchesId(vulnerability, q))
			);
		}
		return entry.version.toLowerCase().includes(version);
	});
}

/**
 * 지원이 끝난 계열은 제조사가 새 취약점을 평가하지 않는다.
 * 걸린 취약점이 없어도 없음으로 세지 않아, 그런 버전은 어느 쪽에도 들지 않는다.
 */
export function filterByStatus(
	rows: VersionRow[],
	status: VulnerabilityStatus | undefined
): VersionRow[] {
	if (!status) return rows;
	if (status === 'affected') return rows.filter(({ entry }) => entry.vulns.length > 0);
	return rows.filter(({ entry }) => entry.vulns.length === 0 && !entry.eol);
}

/** 지원이 끝난 계열의 버전이 하나라도 있는지. 있을 때만 안내와 표시 옵션을 둔다. */
export function hasEol(data: PackageData): boolean {
	return data.versions.some((entry) => entry.eol);
}

const COMPARATORS: Record<SortKey, (a: VersionRow, b: VersionRow) => number> = {
	// rank는 최신이 0이라 뒤집어야 낮은 버전이 앞에 온다.
	version: (a, b) => b.rank - a.rank,
	released: (a, b) => a.entry.released.localeCompare(b.entry.released),
	severity: (a, b) =>
		compareSeverity(a.top, b.top) || a.entry.vulns.length - b.entry.vulns.length,
	total: (a, b) => a.entry.vulns.length - b.entry.vulns.length,
	cvss: (a, b) => (a.cvss ?? -1) - (b.cvss ?? -1),
	epss: (a, b) => (a.epss ?? -1) - (b.epss ?? -1)
};

export function sortRows(rows: VersionRow[], sort: Sort | undefined): VersionRow[] {
	if (!sort) return rows;
	const sign = sort.direction === 'ascending' ? 1 : -1;
	return rows.toSorted((a, b) => sign * COMPARATORS[sort.key](a, b));
}

/**
 * 계열을 부르는 이름. PHP 8.4처럼 메이저 안의 작은 계열을 따로 지원하는 제품의 계열은 두 자리로 적혀 있다.
 */
export function lineUnit(line: string): 'major' | 'line' {
	return line.includes('.') ? 'line' : 'major';
}

/** 계열을 최신순으로. 메이저 선택 상자에 쓴다. */
export function listLines(data: PackageData): string[] {
	return [...new Set(data.versions.map((entry) => entry.line))];
}

export type VulnerabilitySortKey = 'severity' | 'cvss' | 'epss';

const VULNERABILITY_VALUES: Record<VulnerabilitySortKey, (v: Vulnerability) => number> = {
	severity: (vulnerability) => compareSeverity(vulnerability.severity, 'none'),
	cvss: (vulnerability) => vulnerability.cvss?.score ?? -1,
	epss: (vulnerability) => vulnerability.epss?.probability ?? -1
};

/** 모달 목록의 순서. 기준을 고르지 않으면 검색어와 맞는 것, 심각한 것, 점수 높은 것 순이다. */
export function sortVulnerabilities(
	vulnerabilities: Vulnerability[],
	key: VulnerabilitySortKey | undefined,
	q: string
): Vulnerability[] {
	const { severity, cvss } = VULNERABILITY_VALUES;
	if (key) {
		const value = VULNERABILITY_VALUES[key];
		return vulnerabilities.toSorted((a, b) => value(b) - value(a));
	}
	const hit = (vulnerability: Vulnerability) =>
		isIdSearch(q.trim()) && matchesId(vulnerability, q.trim()) ? 1 : 0;
	return vulnerabilities.toSorted(
		(a, b) => hit(b) - hit(a) || severity(b) - severity(a) || cvss(b) - cvss(a)
	);
}
