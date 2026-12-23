import type { Interval, Vulnerability } from '#lib/data/types.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import { CVSS_SEVERITIES, fetchRecord, pickMetric, recordMetrics, weaknessesOf } from './cve-list.ts';
import type { EpssScores } from './epss.ts';
import { excerpt, firstSentence } from './text.ts';

/**
 * 제조사가 릴리스 노트에만 적은 보안 수정. CVE 번호가 없거나, 번호는 있어도 기록이 이 제품을
 * 가리키지 않아 다른 출처에서는 찾을 수 없다. 같은 수정은 계열마다 하나씩, 고친 버전을 모은다.
 */
export type ReleaseFix = {
	id: string;
	/** 릴리스 노트의 문장. */
	text: string;
	url: string;
	/** YYYY-MM-DD */
	published: string;
	/** 고친 버전(정규화). */
	fixed: string[];
};

/**
 * 계열마다 고친 버전 이전을 해당으로 본다. 릴리스 노트는 언제 생긴 문제인지 적지 않으므로
 * 고친 기록이 없는 계열에 대해서는 말하지 않는다.
 */
export function fixedRanges(fixed: string[], scheme: VersionScheme): Interval[] {
	const lowest = new Map<string, string>();
	for (const version of fixed) {
		const line = scheme.line(version);
		const known = lowest.get(line);
		if (!known || scheme.compare(version, known) < 0) lowest.set(line, version);
	}
	return [...lowest].flatMap(([line, version]) => {
		const introduced = scheme.normalize(`${line}.0`);
		return introduced && scheme.compare(introduced, version) < 0
			? [{ introduced, fixed: version }]
			: [];
	});
}

/** 수정 하나를 취약점으로 바꾼다. 점수와 심각도는 CVE 기록에 있을 때만 적는다. */
export async function fromReleaseFix(
	fix: ReleaseFix,
	scheme: VersionScheme,
	epss: EpssScores
): Promise<Vulnerability | undefined> {
	const intervals = fixedRanges(fix.fixed, scheme);
	if (!intervals.length) return undefined;
	const isCve = fix.id.startsWith('CVE-');
	const record = isCve ? await fetchRecord(fix.id) : undefined;
	const cna = record?.containers.cna;
	const metric = record ? pickMetric(recordMetrics(record)) : undefined;
	const label = metric?.baseSeverity?.toUpperCase();
	const description = cna?.descriptions?.find((item) => item.lang.startsWith('en'))?.value.trim();
	const summary = excerpt(description ?? fix.text);
	return {
		id: fix.id,
		sourceId: fix.id,
		aliases: [],
		title: cna?.title?.trim() || firstSentence(summary),
		summary,
		severity: label && label in CVSS_SEVERITIES ? CVSS_SEVERITIES[label] : 'unknown',
		cvss: metric
			? { score: metric.baseScore, version: metric.version, vector: metric.vectorString }
			: undefined,
		epss: epss.get(fix.id),
		published: fix.published,
		weaknesses: cna ? weaknessesOf(cna) : undefined,
		intervals,
		links: [
			{ kind: 'vendor', url: fix.url },
			...(record
				? [{ kind: 'cve' as const, url: `https://www.cve.org/CVERecord?id=${fix.id}` }]
				: [])
		],
		unreviewed: true
	};
}
