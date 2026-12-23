import type { Release } from './ecosystem.ts';
import { githubHeaders, requestJson } from './http.ts';

const PAGE_SIZE = 100;

type GithubRelease = { tag_name: string; published_at: string | null; draft: boolean };

/** 저장소의 GitHub 릴리스를 버전 목록으로 읽는다. */
export async function githubReleases(repository: string): Promise<Release[]> {
	const releases: Release[] = [];
	for (let page = 1; ; page++) {
		const batch = await requestJson<GithubRelease[]>(
			`https://api.github.com/repos/${repository}/releases?per_page=${PAGE_SIZE}&page=${page}`,
			{ headers: githubHeaders }
		);
		for (const { tag_name, published_at, draft } of batch) {
			if (!draft && published_at) {
				releases.push({ version: tag_name, released: published_at.slice(0, 10) });
			}
		}
		if (batch.length < PAGE_SIZE) return releases;
	}
}
