import { inInterval } from '#lib/judge/affected.ts';
import { toCveIntervals } from '#lib/judge/cve-record.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import { loadOracleCpuPages, oracleTableRows } from './oracle-cpu.ts';

const CVE = /\bCVE-\d{4}-\d+\b/;
let rows: Promise<MysqlCpuRow[]> | undefined;

type MysqlCpuRow = { id: string; versions: string };

/** 한 행이 Server와 Cluster를 함께 적더라도 Server의 버전만 읽는다. */
export function mysqlCpuRows(html: string): MysqlCpuRow[] {
	return oracleTableRows(html).flatMap((cells) => {
		const id = CVE.exec(cells[0] ?? '')?.[0];
		const products = cells[1]?.split(',').map((product) => product.trim()) ?? [];
		if (!id || !products.includes('MySQL Server')) return [];
		// 외부 라이브러리 자체의 CVE는 MySQL Server 자체의 공지와 별개다.
		if (/\b(?:Packaging|Compiling|Docker Images)\s*\(/i.test(cells[2] ?? '')) return [];
		const last = cells.findLast(Boolean) ?? '';
		const named = /(?:^|;)\s*MySQL Server:\s*([^;]+)/i.exec(last);
		const versions = named?.[1] ?? (products.length === 1 && !last.includes(':') ? last : '');
		return versions ? [{ id, versions }] : [];
	});
}

async function loadMysqlCpuRows(): Promise<MysqlCpuRow[]> {
	const found = (await loadOracleCpuPages()).flatMap(({ html }) => mysqlCpuRows(html));
	if (!found.length) throw new Error('Oracle CPU/CSPU에서 MySQL Server 행을 찾지 못했다');
	return found;
}

export async function mysqlAffected(version: string, scheme: VersionScheme): Promise<string[]> {
	rows ??= loadMysqlCpuRows();
	const affected = new Set<string>();
	for (const { id, versions } of await rows) {
		const entries = versions.split(',').map((entry) => ({ version: entry.trim() }));
		const { intervals } = toCveIntervals(entries, scheme);
		if (intervals.some((interval) => inInterval(version, interval, scheme))) affected.add(id);
	}
	return [...affected];
}
