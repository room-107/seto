/**
 * CVE 기록과 제조사 자료를 함께 쓰는 제품(db.statements)의 표를 제조사 자료 전부와 대조한다.
 * verify는 제조사가 해당한다고 답한 번호가 표에 있는지만 보고, 여기서는 취약점마다 배포된 모든 버전의 판정과
 * 고친 버전, 대조하지 못한 까닭까지 센다. 위험한 버전을 안전하다고 보여주는 불일치가 있으면 실패로 끝난다.
 *   node scripts/audit-vendor.ts [--only db/mongodb,...]
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { PackageData, VersionEntry, Vulnerability } from '#lib/data/types.ts';
import { isAffected } from '#lib/judge/affected.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import { targets } from '../seto.config.ts';
import { fetchRecord } from './collect/cve-list.ts';
import { db, isClientOnly, recordRanges, rereadStatements } from './collect/ecosystems/db.ts';
import type { VendorStatement } from './collect/vendor-statement.ts';
import { isStatedAffected } from './collect/vendor-statements.ts';

const DATA_DIR = path.join(import.meta.dirname, '../static/data');

type Finding = {
	kind: 'unread' | 'unpublished' | 'out-of-scope' | 'not-listed' | 'compared';
	note?: string;
	/** 제조사는 해당한다고 하는데 표는 아니라고 하는 버전. */
	unsafe: string[];
	/** 표만 해당한다고 하는 버전. CVE 기록이 더 넓은 경우다. */
	wider: string[];
};

/** 이슈는 계열마다 고친 버전만 적는다. 기록이 그 계열 안에서 시작 버전을 따로 적었으면 그 앞은 해당하지 않는다. */
function belowLineFix(
	version: string,
	{ lineFixes = [] }: VendorStatement,
	vulnerability: Vulnerability | undefined,
	scheme: VersionScheme
): boolean {
	const line = scheme.line(version);
	const last = lineFixes.filter((fix) => scheme.line(fix) === line).sort(scheme.compare).at(-1);
	if (!last || scheme.compare(version, last) >= 0) return false;
	const starts = (vulnerability?.intervals ?? [])
		.map(({ introduced }) => introduced)
		.filter((start) => start !== undefined && scheme.line(start) === line) as string[];
	return !starts.some((start) => scheme.compare(start, version) > 0);
}

async function compare(
	name: string,
	statement: VendorStatement,
	data: PackageData,
	scheme: VersionScheme
): Promise<Finding> {
	const empty = { unsafe: [], wider: [] };
	const record = statement.id.startsWith('CVE-') ? await fetchRecord(statement.id) : undefined;
	if (statement.id.startsWith('CVE-') && record?.cveMetadata.state !== 'PUBLISHED') {
		return { kind: 'unpublished', ...empty };
	}
	const index = data.vulnerabilities.findIndex(({ id, aliases }) =>
		[id, ...aliases].some((other) => other === statement.id)
	);
	const vulnerability = data.vulnerabilities[index];
	if (statement.unread && !statement.lineFixes?.length && !statement.intervals.length) {
		return { kind: 'unread', note: statement.unread, ...empty };
	}
	const known = await recordRanges(name, statement.id);
	const judged = data.versions.map((entry: VersionEntry) => {
		const version = scheme.normalize(entry.version) as string;
		return {
			version,
			table: entry.vulns.includes(index),
			vendor:
				isStatedAffected(version, statement, known, scheme) ||
				belowLineFix(version, statement, vulnerability, scheme),
			record: isAffected(version, { intervals: known, exact: [] }, scheme)
		};
	});
	if (!vulnerability) {
		const affected = judged.filter(({ vendor }) => vendor).map(({ version }) => version);
		if (!affected.length) return { kind: 'not-listed', ...empty };
		return isClientOnly(name, record)
			? { kind: 'out-of-scope', note: '클라이언트만의 취약점', ...empty }
			: { kind: 'compared', unsafe: affected, wider: [] };
	}
	return {
		kind: 'compared',
		unsafe: judged.filter(({ vendor, table }) => vendor && !table).map(({ version }) => version),
		wider: judged.filter(({ vendor, table }) => !vendor && table).map(({ version }) => version)
	};
}

const at = process.argv.indexOf('--only');
const only = at < 0 ? undefined : new Set(process.argv[at + 1]?.split(','));

for (const target of targets) {
	const key = `${target.ecosystem}/${target.slug ?? target.name}`;
	if (!target.db?.statements || (only && !only.has(key))) continue;
	const data = JSON.parse(await readFile(path.join(DATA_DIR, `${key}.json`), 'utf8')) as PackageData;
	const scheme = db.scheme(target.name);
	const statements = [...(await rereadStatements(target.name)).values()];
	const findings = await Promise.all(
		statements.map(async (statement) => ({
			statement,
			...(await compare(target.name, statement, data, scheme))
		}))
	);
	const of = (kind: Finding['kind']) => findings.filter((finding) => finding.kind === kind);
	const compared = of('compared');
	const unsafe = compared.filter((finding) => finding.unsafe.length);
	const wider = compared.filter((finding) => finding.wider.length);
	for (const { statement, unsafe: versions } of unsafe) {
		console.log(`위험 ${key} ${statement.id}: 표에 빠진 버전 [${versions}] ${statement.url}`);
	}
	for (const { statement, wider: versions } of wider) {
		console.log(`표가 더 넓음 ${key} ${statement.id}: ${versions.length}개 [${versions.slice(0, 12)}]`);
	}
	for (const { statement, note } of [...of('unread'), ...of('out-of-scope'), ...of('unpublished')]) {
		console.log(`대조 못 함 ${key} ${statement.id} ${statement.published ?? ''}: ${note ?? '공개된 CVE 기록이 없다'}`);
	}
	const known = new Set(statements.flatMap(({ id, aliases }) => [id, ...aliases]));
	const silent = data.vulnerabilities.filter(({ id }) => !known.has(id));
	console.log(`제조사 자료에 없음 ${key}: ${silent.map(({ id }) => id).join(', ')}`);
	const inTable = (test: (vulnerability: Vulnerability) => unknown) =>
		data.vulnerabilities.filter(test).length;
	console.log(
		[
			`${key}: 대조 ${compared.length}건`,
			`위험한 불일치 ${unsafe.length}건`,
			`넓힘 ${inTable(({ widened }) => widened)}건`,
			`보충 ${inTable(({ unreviewed }) => unreviewed)}건`,
			`표가 더 넓음 ${wider.length}건`,
			`읽지 못함 ${of('unread').length}건`,
			`대상 아님 ${of('out-of-scope').length}건`,
			`기록 없음 ${of('unpublished').length}건`,
			`목록 이전 버전만 해당 ${of('not-listed').length}건`,
			`제조사 자료에 없는 기록 ${silent.length}건`
		].join(', ')
	);
	const withoutFixes = compared.filter(({ statement }) => statement.lineFixes?.length === 0);
	if (withoutFixes.length) {
		console.log(
			`${key}: 이슈에서 고친 버전을 확인하지 못해 알림 목록으로만 대조 ${withoutFixes.length}건 [${withoutFixes.map(({ statement }) => statement.id)}]`
		);
	}
	if (unsafe.length) process.exitCode = 1;
}
