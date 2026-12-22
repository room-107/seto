import type { Reference, ReferenceKind } from '#lib/data/types.ts';

/** 한 취약점에 붙이는 참고 링크 수. 패치와 릴리스 노트가 먼저 온다. */
const MAX_REFERENCES = 8;

const ORDER: ReferenceKind[] = ['fix', 'release', 'advisory', 'report', 'article', 'other'];

/** OSV의 참고 링크 종류. GitHub이 만든 기록은 커밋도 WEB으로 적어서 주소로 다시 가른다. */
const BY_TYPE: Partial<Record<string, ReferenceKind>> = {
	FIX: 'fix',
	ADVISORY: 'advisory',
	REPORT: 'report',
	ARTICLE: 'article'
};

/** 종류를 알 수 있는 주소 모양. 위에서부터 먼저 맞는 것을 쓴다. */
const BY_URL: [RegExp, ReferenceKind][] = [
	[/\/commit\/[0-9a-f]{7,}|\/commits?\/|\/pull\/\d+|\/merge_requests\/\d+/i, 'fix'],
	[/\/releases\/tag\/|\/releases?\b|changelog|release-?notes/i, 'release'],
	[/\/security\/advisories\/|\/advisor(y|ies)\/|security-?advisor|\/security\/|\/alerts?\b|\/cve-\d/i, 'advisory'],
	[/\/issues\/\d+|bugzilla|hackerone\.com|huntr\.(dev|com)|\/bug\/|\/jira\//i, 'report']
];

/** 원문 링크로 이미 보여주는 곳. 참고 자료에서 빼서 같은 링크가 두 번 나오지 않게 한다. */
const SHOWN_ELSEWHERE = /osv\.dev\/vulnerability|github\.com\/advisories\/GHSA|nvd\.nist\.gov\/vuln\/detail|cve\.org\/CVERecord/i;

export function classifyReference(url: string, type?: string): ReferenceKind {
	return BY_URL.find(([pattern]) => pattern.test(url))?.[1] ?? BY_TYPE[type ?? ''] ?? 'other';
}

/** 겹치는 링크와 원문 링크를 빼고, 종류 순서로 몇 개만 남긴다. */
export function pickReferences(
	candidates: readonly { url: string; type?: string }[],
	exclude: readonly string[] = []
): Reference[] | undefined {
	const seen = new Set(exclude.map((url) => url.replace(/\/$/, '')));
	const picked: Reference[] = [];
	for (const { url, type } of candidates) {
		const key = url.replace(/\/$/, '');
		if (type === 'PACKAGE' || seen.has(key) || SHOWN_ELSEWHERE.test(url)) continue;
		if (!/^https?:\/\//.test(url)) continue;
		seen.add(key);
		picked.push({ kind: classifyReference(url, type), url });
	}
	picked.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
	return picked.length ? picked.slice(0, MAX_REFERENCES) : undefined;
}
