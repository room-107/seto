import type { VersionScheme } from '#lib/versions/scheme.ts';
import type { GithubAdvisory } from './github-advisories.ts';
import { request } from './http.ts';
import type { ReleaseFix } from './release-fixes.ts';

/** PHP가 버전마다 고친 것을 적는 변경 기록. 같이 든 라이브러리(libgd, uriparser)의 CVE도 여기에는 있다. */
const CHANGELOG = 'https://www.php.net/ChangeLog-8.php';

const VERSION = /<section class="version" id="([\d.]+)">([\s\S]*?)<\/section>/g;
const DATE = /<time[^>]*datetime=['"](\d{4}-\d{2}-\d{2})/;
const ITEM = /<li>([\s\S]*?)(?=<li>|<\/li>)/g;
const CVE = /CVE-\d{4}-\d+/g;

const plain = (html: string) =>
	html
		.replace(/<[^>]+>/g, '')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#0?39;/g, "'")
		.replace(/&amp;/g, '&')
		.replace(/\s+/g, ' ')
		.trim();

/** `Fixed bug GH-21468 (설명). (CVE-…)`에서 설명만 남긴다. */
const describe = (text: string) =>
	text
		.replace(/\s*\((?:CVE-\d{4}-\d+(?:,\s*)?)+\)\.?$/, '')
		.replace(/^Fixed (?:bug )?(?:CVE-\d{4}-\d+|GHSA[-\w]+|GH-\d+|#\d+) \((.+)\)\.?$/, '$1');

/** 변경 기록에서 CVE 번호를 적은 항목. 번호마다 고친 버전을 모으고, 글과 날짜는 가장 먼저 나온 것을 쓴다. */
export function parsePhpChangelog(html: string, scheme: VersionScheme): ReleaseFix[] {
	const byId = new Map<string, ReleaseFix>();
	for (const [, raw, body] of html.matchAll(VERSION)) {
		const version = scheme.normalize(raw);
		const published = DATE.exec(body)?.[1];
		if (!version || !published) continue;
		for (const [, item] of body.matchAll(ITEM)) {
			const text = plain(item);
			for (const id of new Set(text.match(CVE) ?? [])) {
				const known = byId.get(id);
				const fixed = [...(known?.fixed ?? []), version];
				const url = `${CHANGELOG}#${raw}`;
				byId.set(
					id,
					known && known.published <= published
						? { ...known, fixed }
						: { id, text: describe(text), url, published, fixed }
				);
			}
		}
	}
	return [...byId.values()];
}

export async function loadPhpChangelog(scheme: VersionScheme): Promise<ReleaseFix[]> {
	const fixes = parsePhpChangelog(await (await request(CHANGELOG)).text(), scheme);
	if (!fixes.length) throw new Error('PHP 변경 기록에서 CVE를 찾지 못했다');
	return fixes;
}

/** php-src의 공지는 패키지 칸이 비었거나 확장 이름이다. 저장소에 PHP뿐이라 모두 PHP로 본다. */
export const asPhp = (advisory: GithubAdvisory): GithubAdvisory => ({
	...advisory,
	vulnerabilities: (advisory.vulnerabilities ?? []).map((item) => ({
		...item,
		package: { name: 'php' }
	}))
});
