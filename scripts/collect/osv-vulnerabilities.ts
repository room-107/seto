import type { KnownSeverity, Vulnerability } from '#lib/data/types.ts';
import { mergeSpecs, toAffectedSpec } from '#lib/judge/affected.ts';
import type { OsvVulnerability } from '#lib/judge/osv.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import { scoreVectors } from './cvss.ts';
import type { EpssScores } from './epss.ts';
import { pickReferences } from './references.ts';
import { excerpt, firstSentence } from './text.ts';

const SEVERITY_LABELS: Record<string, KnownSeverity> = {
	CRITICAL: 'critical',
	HIGH: 'high',
	MODERATE: 'moderate',
	MEDIUM: 'moderate',
	LOW: 'low'
};

/** CVSS 명세의 등급 구간. 출처가 등급을 적지 않았을 때만 쓴다. */
function severityFromScore(score: number): KnownSeverity {
	if (score >= 9) return 'critical';
	if (score >= 7) return 'high';
	if (score >= 4) return 'moderate';
	if (score > 0) return 'low';
	return 'unknown';
}

/**
 * 자기 CVE 번호가 중복이라 취소돼 출처에 번호가 없는 기록. 취소된 번호의 CVE 공식 기록이
 * `replacedBy`로 가리키는 번호를 적는다. 번호가 있어야 실제 공격 목록과 EPSS에서 찾을 수 있다.
 */
const REPLACED_CVES: Record<string, string> = {
	// Next.js의 React2Shell. CVE-2025-66478이 CVE-2025-55182로 합쳐졌다.
	'GHSA-9qr9-h5gf-34mp': 'CVE-2025-55182'
};

function withReplacedCve(record: OsvVulnerability): OsvVulnerability {
	const cve = REPLACED_CVES[record.id];
	return cve ? { ...record, aliases: [...(record.aliases ?? []), cve] } : record;
}

/** 서로를 alias로 가리키는 기록(GHSA와 PYSEC 등)을 한 취약점으로 묶는다. */
function groupByAlias(records: OsvVulnerability[]): OsvVulnerability[][] {
	const groupOf = new Map<string, OsvVulnerability[]>();
	for (const record of records) {
		const ids = [record.id, ...(record.aliases ?? [])];
		const merged = [...new Set(ids.flatMap((id) => groupOf.get(id) ?? []).concat(record))];
		for (const member of merged) {
			for (const id of [member.id, ...(member.aliases ?? [])]) groupOf.set(id, merged);
		}
	}
	return [...new Set(groupOf.values())];
}

function links(ids: string[]): Vulnerability['links'] {
	const result: Vulnerability['links'] = [];
	const ghsa = ids.find((id) => id.startsWith('GHSA-'));
	const cve = ids.find((id) => id.startsWith('CVE-'));
	result.push({ kind: 'osv', url: `https://osv.dev/vulnerability/${ghsa ?? ids[0]}` });
	if (ghsa) result.push({ kind: 'ghsa', url: `https://github.com/advisories/${ghsa}` });
	if (cve) result.push({ kind: 'nvd', url: `https://nvd.nist.gov/vuln/detail/${cve}` });
	return result;
}

export type OsvContext = {
	/** OSV의 ecosystem 이름과 패키지명이 이 패키지의 것인지. */
	matches(pkg: { name: string; ecosystem: string }): boolean;
	scheme: VersionScheme;
	epss: EpssScores;
};

/** OSV 기록을 공통 형식으로 바꾼다. 철회된 기록과 다른 패키지의 범위는 뺀다. */
export function toVulnerabilities(records: OsvVulnerability[], context: OsvContext): Vulnerability[] {
	const active = records.filter((record) => !record.withdrawn).map(withReplacedCve);
	return groupByAlias(active)
		.map((group) => {
			const primary = group.find((record) => record.id.startsWith('GHSA-')) ?? group[0];
			const ids = [...new Set(group.flatMap((record) => [record.id, ...(record.aliases ?? [])]))];
			const cve = ids.filter((id) => id.startsWith('CVE-')).sort()[0];
			const id = cve ?? primary.id;
			const spec = mergeSpecs(
				group.flatMap((record) =>
					(record.affected ?? [])
						.filter((affected) => affected.package && context.matches(affected.package))
						.map((affected) => toAffectedSpec(affected, context.scheme))
				)
			);
			const cvss = scoreVectors(
				group.flatMap((record) => (record.severity ?? []).map((severity) => severity.score))
			);
			const label = group
				.map((record) => record.database_specific?.severity?.toUpperCase())
				.find((value) => value !== undefined && value in SEVERITY_LABELS);
			const details = primary.details?.trim();
			const summary = details ? excerpt(details) : undefined;
			// 제목이 없는 기록(PyPA의 일부)은 묶음의 다른 기록에서 찾고, 그래도 없으면 요약의 첫 문장을 쓴다.
			// 요약과 같은 글에서 따야 화면이 제목과 요약이 겹치는 것을 알아보고 한 번만 보여준다.
			const titled = primary.summary?.trim() || group.map((record) => record.summary?.trim()).find(Boolean);
			const published = group
				.map((record) => record.published)
				.filter((value) => value !== undefined)
				.sort()[0];
			const modified = group
				.map((record) => record.modified)
				.filter((value) => value !== undefined)
				.sort()
				.at(-1);
			const weaknesses = [
				...new Set(group.flatMap((record) => record.database_specific?.cwe_ids ?? []))
			]
				.filter((cwe) => /^CWE-\d+$/.test(cwe))
				.map((cwe) => ({ id: cwe }));
			const sourceLinks = links([primary.id, ...ids]);
			const vulnerability: Vulnerability = {
				id,
				sourceId: primary.id,
				aliases: ids.filter((other) => other !== id).sort(),
				title: titled || (summary ? firstSentence(summary) : id),
				summary,
				severity: label ? SEVERITY_LABELS[label] : cvss ? severityFromScore(cvss.score) : 'unknown',
				cvss,
				epss: cve ? context.epss.get(cve) : undefined,
				published: published?.slice(0, 10) ?? '',
				modified: modified?.slice(0, 10),
				weaknesses: weaknesses.length ? weaknesses : undefined,
				references: pickReferences(
					group.flatMap((record) => record.references ?? []),
					sourceLinks.map((link) => link.url)
				),
				intervals: spec.intervals,
				exact: spec.exact.length ? spec.exact : undefined,
				links: sourceLinks
			};
			return vulnerability;
		})
		.sort((a, b) => b.published.localeCompare(a.published) || a.id.localeCompare(b.id));
}
