import type { VersionScheme } from '#lib/versions/scheme.ts';
import { githubHeaders, requestJson } from './http.ts';

const RELEASES = 'https://api.github.com/repos/redis/redis/releases';
const PAGE_SIZE = 100;
const CVES = /\bCVE-\d{4}-\d+\b/g;
let fixes: Promise<RedisFixes> | undefined;

type Release = { tag_name: string; body: string | null; draft?: boolean; prerelease?: boolean };
type RedisFixes = Map<string, Map<string, string>>;

/** 같은 CVE를 뒤의 릴리스 노트에서 또 언급해도 그 계열의 첫 수정 버전만 쓴다. */
export function redisReleaseFixes(releases: Release[], scheme: VersionScheme): RedisFixes {
	const byId: RedisFixes = new Map();
	for (const release of releases) {
		if (release.draft || release.prerelease) continue;
		const version = scheme.normalize(release.tag_name);
		if (!version) continue;
		const line = scheme.line(version);
		// 옛 릴리스에는 Security 제목 없이 CVE를 변경 사항에 바로 적기도 한다.
		for (const id of new Set(release.body?.match(CVES) ?? [])) {
			const byLine = byId.get(id) ?? new Map<string, string>();
			const current = byLine.get(line);
			if (!current || scheme.compare(version, current) < 0) byLine.set(line, version);
			byId.set(id, byLine);
		}
	}
	return byId;
}

export function affectedBeforeRedisFix(
	fixed: RedisFixes,
	version: string,
	scheme: VersionScheme
): string[] {
	const line = scheme.line(version);
	return [...fixed].flatMap(([id, byLine]) => {
		const upper = byLine.get(line);
		return upper && scheme.compare(version, upper) < 0 ? [id] : [];
	});
}

export function loadRedisFixes(scheme: VersionScheme): Promise<RedisFixes> {
	fixes ??= (async () => {
		const all: Release[] = [];
		for (let page = 1; ; page++) {
			const batch = await requestJson<Release[]>(
				`${RELEASES}?per_page=${PAGE_SIZE}&page=${page}`,
				{ headers: githubHeaders }
			);
			all.push(...batch);
			if (batch.length < PAGE_SIZE) break;
		}
		const found = redisReleaseFixes(all, scheme);
		if (!found.size) throw new Error('Redis 릴리스 노트에서 CVE를 찾지 못했다');
		return found;
	})();
	return fixes;
}
