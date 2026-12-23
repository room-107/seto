import type { Interval } from '#lib/data/types.ts';
import { readRuntimeRows } from '#lib/judge/dotnet.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import { githubHeaders, request } from './http.ts';

type Issue = { title: string; body: string | null; html_url: string };

export type Advisory = { url: string; intervals: Interval[] };

/** 저장소에 보안 공지 이슈로 올라온 CVE마다의 런타임 패키지 범위. 제목에 CVE 번호가 있다. */
export async function loadDotnetAnnouncements(
	repository: string,
	scheme: VersionScheme
): Promise<Map<string, Advisory>> {
	const found = new Map<string, Advisory>();
	for (let page = 1; ; page++) {
		const url = `https://api.github.com/repos/${repository}/issues?labels=Security&state=all&per_page=100&page=${page}`;
		const issues = (await (await request(url, { headers: githubHeaders })).json()) as Issue[];
		for (const issue of issues) {
			const intervals = readRuntimeRows(issue.body ?? '', scheme);
			if (!intervals.length) continue;
			for (const [id] of issue.title.matchAll(/CVE-\d{4}-\d+/g)) {
				found.set(id, { url: issue.html_url, intervals });
			}
		}
		if (issues.length < 100) return found;
	}
}
