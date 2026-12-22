import { inInterval } from '#lib/judge/affected.ts';
import { toCveIntervals } from '#lib/judge/cve-record.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import { request } from './http.ts';

/**
 * 제조사 보안 공지가 그 버전에 해당한다고 적은 CVE. 수집한 표를 검증하는 데만 쓴다.
 * 공지의 형식이 제품마다 달라서 제품별로 읽는다. 읽는 방법이 없는 제품은 오류를 낸다.
 */

type Reader = (version: string, scheme: VersionScheme) => Promise<string[]>;

const text = async (url: string) => (await request(url)).text();
const plain = (html: string) =>
	html
		.replace(/<[^>]+>/g, ' ')
		.replace(/&[a-z]+;/g, ' ')
		.replace(/\s+/g, ' ');
const CVE = /CVE-\d{4}-\d+/;

/** https://www.postgresql.org/support/security/17/ 의 표: 번호, 영향 계열, 계열별 수정 버전 */
const postgresql: Reader = async (version, scheme) => {
	const line = scheme.line(version);
	const html = await text(`https://www.postgresql.org/support/security/${line}/`);
	const affected: string[] = [];
	for (const [, row] of html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
		const cells = [...row.matchAll(/<td>([\s\S]*?)<\/td>/g)].map(([, cell]) => plain(cell).trim());
		const id = CVE.exec(cells[0] ?? '')?.[0];
		if (!id || cells.length < 3) continue;
		if (!cells[1].split(',').some((series) => series.trim() === line)) continue;
		const fixed = cells[2]
			.split(',')
			.map((candidate) => scheme.normalize(candidate.trim()))
			.find((candidate) => candidate !== undefined && scheme.line(candidate) === line);
		if (!fixed || scheme.compare(version, fixed) < 0) affected.push(id);
	}
	return affected;
};

/** https://nginx.org/en/security_advisories.html 의 항목: `Not vulnerable: 1.27.4+, 1.26.3+ Vulnerable: 1.5.6-1.27.3` */
const nginx: Reader = async (version, scheme) => {
	const page = plain(await text('https://nginx.org/en/security_advisories.html'));
	const affected: string[] = [];
	const pattern = /(CVE-\d{4}-\d+)[^:]*?Not vulnerable:([^:]*?)Vulnerable:\s*([\d.,\s-]+)/g;
	for (const [, id, notVulnerable, vulnerable] of page.matchAll(pattern)) {
		const inRange = vulnerable.split(',').some((range) => {
			const [from, to = from] = range.trim().split('-').map((part) => scheme.normalize(part.trim()));
			return from && to && inInterval(version, { introduced: from, lastAffected: to }, scheme);
		});
		const fixes = [...notVulnerable.matchAll(/([\d.]+)\+/g)]
			.map(([, fix]) => scheme.normalize(fix))
			.filter((fix) => fix !== undefined);
		const fixedHere = fixes.some(
			(fix) => scheme.line(fix) === scheme.line(version) && scheme.compare(version, fix) >= 0
		);
		if (inRange && !fixedHere) affected.push(id);
	}
	return affected;
};

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const CPU_FIRST_YEAR = new Date().getFullYear() - 2;
let cpuRows: Promise<{ id: string; versions: string }[]> | undefined;

/**
 * Oracle 보안 공지(Critical Patch Update)의 MySQL 표.
 * 마지막 칸이 `MySQL Server: 8.4.0-8.4.12, 9.7.0-9.7.3; MySQL Cluster: ...` 또는 `8.0.42 and prior` 꼴이다.
 */
async function loadCpuRows() {
	const pages: string[] = [];
	for (let year = CPU_FIRST_YEAR; year <= new Date().getFullYear(); year++) {
		// 분기 공지(1, 4, 7, 10월)는 cpu, 그 사이 달의 공지는 cspu로 시작한다. 없는 달은 건너뛴다.
		MONTHS.forEach((month, index) => pages.push(`${index % 3 === 0 ? 'cpu' : 'cspu'}${month}${year}`));
	}
	const htmls = await Promise.all(
		pages.map((page) => text(`https://www.oracle.com/security-alerts/${page}.html`).catch(() => ''))
	);
	if (htmls.every((html) => html === '')) throw new Error('Oracle 보안 공지를 하나도 받지 못했다');
	return htmls.flatMap((html) =>
		[...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].flatMap(([, row]) => {
			const cells = [...row.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(([, cell]) =>
				plain(cell).trim()
			);
			const id = CVE.exec(cells[0] ?? '')?.[0];
			if (!id || !cells[1]?.includes('MySQL Server')) return [];
			const last = cells.findLast((cell) => cell !== '') ?? '';
			const server = /MySQL Server:([^;]*)/.exec(last)?.[1] ?? (last.includes(':') ? '' : last);
			return [{ id, versions: server }];
		})
	);
}

const mysql: Reader = async (version, scheme) => {
	cpuRows ??= loadCpuRows();
	const affected = new Set<string>();
	for (const { id, versions } of await cpuRows) {
		const entries = versions
			.split(',')
			.map((entry) => ({ version: entry.trim(), status: 'affected' }))
			.filter((entry) => entry.version);
		const { intervals } = toCveIntervals(entries, scheme);
		if (intervals.some((interval) => inInterval(version, interval, scheme))) affected.add(id);
	}
	return [...affected];
};

const READERS: Record<string, Reader> = { PostgreSQL: postgresql, nginx, MySQL: mysql };

export function queryVendorAdvisories(
	name: string,
	version: string,
	scheme: VersionScheme
): Promise<string[]> {
	const reader = READERS[name];
	if (!reader) throw new Error(`${name}: 제조사 공지를 자동으로 대조하는 방법이 없다`);
	return reader(version, scheme);
}
