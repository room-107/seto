import type { PackageData, Vulnerability } from '#lib/data/types.ts';

/** 패키지 하나의 번역. 출처 번호(sourceId)마다 제목과 요약이 있다. */
export type TranslatedTexts = Record<string, { title: string; summary: string }>;

function localizeOne(vulnerability: Vulnerability, texts: TranslatedTexts): Vulnerability {
	const found = texts[vulnerability.sourceId];
	if (!found) return vulnerability;
	return {
		...vulnerability,
		title: found.title,
		summary: found.summary || vulnerability.summary,
		original: { title: vulnerability.title, summary: vulnerability.summary }
	};
}

/** 번역이 있는 취약점의 제목과 요약을 번역문으로 바꾸고 원문을 같이 둔다. 번역이 없으면 그대로다. */
export function localize(data: PackageData, texts: TranslatedTexts): PackageData {
	return {
		...data,
		vulnerabilities: data.vulnerabilities.map((vulnerability) => localizeOne(vulnerability, texts)),
		related: data.related.map((related) => ({
			...related,
			vulnerabilities: related.vulnerabilities.map((vulnerability) =>
				localizeOne(vulnerability, texts)
			)
		}))
	};
}
