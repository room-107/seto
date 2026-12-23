import type { VersionScheme } from '#lib/versions/scheme.ts';
import type { Release } from './ecosystem.ts';
import { githubHeaders, requestJson } from './http.ts';

const PAGE_SIZE = 100;

type GithubRelease = { tag_name: string; published_at: string | null; draft: boolean };

/**
 * 저장소의 GitHub 릴리스를 버전 목록으로 읽는다. tagPrefix는 버전 앞에 붙는 말이다(`docker-v29.0.0`).
 * 한 저장소에 같이 올리는 다른 제품의 태그(`client/v0.6.4`, `helm-chart-3.0.0`)는 버전으로 읽히지 않아 빠진다.
 */
export async function githubReleases(repository: string, tagPrefix = ''): Promise<Release[]> {
	const releases: Release[] = [];
	for (let page = 1; ; page++) {
		const batch = await requestJson<GithubRelease[]>(
			`https://api.github.com/repos/${repository}/releases?per_page=${PAGE_SIZE}&page=${page}`,
			{ headers: githubHeaders }
		);
		for (const { tag_name, published_at, draft } of batch) {
			if (!draft && published_at) {
				releases.push({
					version: tag_name.startsWith(tagPrefix) ? tag_name.slice(tagPrefix.length) : tag_name,
					released: published_at.slice(0, 10)
				});
			}
		}
		if (batch.length < PAGE_SIZE) return releases;
	}
}

/**
 * 제조사의 릴리스에 패키지 저장소에만 있는 버전을 더한다. GitHub 릴리스를 쓰기 전의 옛 버전이
 * 저장소에만 있다(Vault 1.5). 같은 버전은 제조사의 것을 쓰고, 배포자가 거둬들였다는 표시만 옮긴다.
 * 제품 버전에는 Go 모듈의 `+incompatible`을 붙이지 않는다.
 */
export function mergeReleases(
	official: Release[],
	registered: Release[],
	scheme: VersionScheme
): Release[] {
	const merged = new Map<string, Release>();
	for (const release of official) {
		const key = scheme.normalize(release.version);
		if (key && !merged.has(key)) merged.set(key, release);
	}
	for (const release of registered) {
		const key = scheme.normalize(release.version);
		if (!key) continue;
		const known = merged.get(key);
		if (!known) {
			merged.set(key, { ...release, version: release.version.replace('+incompatible', '') });
		} else if (release.withdrawn) merged.set(key, { ...known, withdrawn: true });
	}
	return [...merged.values()];
}
