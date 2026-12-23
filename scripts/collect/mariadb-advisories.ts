import type { VersionScheme } from '#lib/versions/scheme.ts';
import { request } from './http.ts';

export const MARIADB_CVES = 'https://mariadb.com/docs/server/security/cve/community-server';

type MariaDbAdvisory = { id: string; date: string; score?: number; fixed: string[] };
let loading: Promise<MariaDbAdvisory[]> | undefined;

export function readMariaDbAdvisories(markdown: string): MariaDbAdvisory[] {
	return markdown.split('\n').flatMap((line) => {
		const columns = line.split('|').map((cell) => cell.trim());
		const id = /^\[(CVE-\d{4}-\d+)\]\(/.exec(columns[1] ?? '')?.[1];
		const date = columns[2] ?? '';
		if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
		// Community Server에 실제 수정 릴리스가 적힌 행만 쓴다. Connector와 계열명만
		// 있는 링크는 이 표의 수정 버전으로 보지 않는다.
		const fixed = [...(columns[4] ?? '').matchAll(
			/\[(\d+(?:\.\d+){2,})\]\(https:\/\/mariadb\.com\/docs\/release-notes\/community-server\/[^)]+\)/g
		)].map(([, version]) => version);
		if (!fixed.length) return [];
		const score = /^(?:10(?:\.0)?|[0-9](?:\.[0-9])?)$/.test(columns[3] ?? '')
			? Number(columns[3])
			: undefined;
		return [{ id, date, ...(score === undefined ? {} : { score }), fixed }];
	});
}

export function loadMariaDbAdvisories(): Promise<MariaDbAdvisory[]> {
	loading ??= (async () => {
		const markdown = await (await request(`${MARIADB_CVES}.md`)).text();
		const advisories = readMariaDbAdvisories(markdown);
		if (!advisories.length) throw new Error('MariaDB 공식 목록에서 Community Server의 수정 버전을 찾지 못했다');
		return advisories;
	})();
	return loading;
}

export function mariaDbAffected(
	version: string,
	{ fixed }: MariaDbAdvisory,
	scheme: VersionScheme
): boolean {
	const inLine = fixed.filter((candidate) => scheme.line(candidate) === scheme.line(version));
	// 수정 버전이 명시된 계열에서만, 처음 고친 버전보다 낮을 때 해당한다.
	return inLine.length > 0 && inLine.every((candidate) => scheme.compare(version, candidate) < 0);
}
