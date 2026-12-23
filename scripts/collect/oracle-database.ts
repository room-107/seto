import { toCveIntervals } from '#lib/judge/cve-record.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import type { Release, ReleaseList } from './ecosystem.ts';
import { requestJson } from './http.ts';
import { loadOracleCpuPages, oracleTableRows } from './oracle-cpu.ts';

type OracleRu = { cycle: string; latest: string; latestReleaseDate?: string; eol: boolean | string };
type OracleDbRow = { id: string; versions: string[] };
let releases: Promise<ReleaseList> | undefined;
let advisories: Promise<(OracleDbRow & { url: string })[]> | undefined;

// 2026년 7월 Oracle RU 공지와 21.23.0.0.260721 패치 표기. 4월 RU 중 재발행된
// 버전은 출시일이 플랫폼마다 달라 포함하지 않는다.
// https://blogs.oracle.com/coretec/oracle-database-monthly-news-july-2026-quick-links
const CONFIRMED_RUS: Release[] = ['19.32', '21.23', '23.26.3'].map((version) => ({
	version,
	released: '2026-07-21'
}));

export function oracleReleases(cycles: OracleRu[], today: string): Release[] {
	const byVersion = new Map(CONFIRMED_RUS.map((row) => [row.version, row]));
	for (const { cycle, latest, latestReleaseDate, eol } of cycles) {
		if (!/^\d+$/.test(String(cycle)) || eol === true || (typeof eol === 'string' && eol <= today)) continue;
		if (!/^\d+(?:\.\d+)+$/.test(latest) || latest.split('.')[0] !== String(cycle)) continue;
		if (!latestReleaseDate || !/^\d{4}-\d\d-\d\d$/.test(latestReleaseDate) || latestReleaseDate > today) continue;
		byVersion.set(latest, { version: latest, released: latestReleaseDate });
	}
	return [...byVersion.values()];
}

/** release-data에는 Oracle 버전 목록이 없다. 발표일이 확인된 RU와 최신 RU만 싣는다. */
export function listOracleReleases(): Promise<ReleaseList> {
	releases ??= (async () => {
		const cycles = await requestJson<OracleRu[]>('https://endoflife.date/api/oracle-database.json');
		return { releases: oracleReleases(cycles, new Date().toISOString().slice(0, 10)) };
	})();
	return releases;
}

/** Autonomous, APEX 등 별도 제품 표가 아닌 Oracle Database Server Risk Matrix만 읽는다. */
export function readOracleDatabaseRows(html: string): OracleDbRow[] {
	const matrix =
		/<h[2-6]\b[^>]*>\s*Oracle Database Server Risk Matrix\s*<\/h[2-6]>([\s\S]*?)(?=<h[2-6]\b|$)/i.exec(html)?.[1];
	const table = matrix?.match(/<table\b[^>]*>[\s\S]*?<\/table>/i)?.[0];
	if (!table) return [];
	const rows = oracleTableRows(table);
	const header = rows.slice(0, 2).find((row) => row.includes('Supported Versions Affected'));
	if (!header) throw new Error('Oracle Database Server 표에서 영향 버전 열을 찾지 못했다');
	return rows.flatMap((cells) => {
		const id = /^\bCVE-\d{4}-\d+\b/.exec(cells[0] ?? '')?.[0];
		if (!id) return [];
		// 다단 헤더의 CVSS 열이 실제 행에서는 낱개 칸이다. 버전 열부터 끝까지의 위치는 같다.
		const fromEnd = header.length - header.indexOf('Supported Versions Affected');
		const versions = cells.at(-fromEnd)?.split(',').map((item) => item.trim()).filter(Boolean) ?? [];
		return versions.length ? [{ id, versions }] : [];
	});
}

export function loadOracleDatabaseAdvisories(): Promise<(OracleDbRow & { url: string })[]> {
	advisories ??= (async () => {
		const rows = (await loadOracleCpuPages()).flatMap(({ url, html }) =>
			readOracleDatabaseRows(html).map((row) => ({ ...row, url }))
		);
		if (!rows.length) throw new Error('Oracle CPU/CSPU에서 Database Server 공지를 찾지 못했다');
		return rows;
	})();
	return advisories;
}

export function oracleDatabaseRanges(versions: string[], scheme: VersionScheme) {
	return toCveIntervals(versions.map((version) => ({ version })), scheme).intervals;
}
