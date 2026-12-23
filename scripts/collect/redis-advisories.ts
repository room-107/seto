import type { VersionScheme } from '#lib/versions/scheme.ts';
import { githubHeaders, requestJson } from './http.ts';
import type { ReleaseFix } from './release-fixes.ts';

const RELEASES = 'https://api.github.com/repos/redis/redis/releases';
const PAGE_SIZE = 100;
const CVES = /\bCVE-\d{4}-\d+\b/g;
let fixes: Promise<RedisFixes> | undefined;

export type RedisRelease = {
	tag_name: string;
	html_url?: string;
	published_at?: string;
	body: string | null;
	draft?: boolean;
	prerelease?: boolean;
};
type RedisFixes = Map<string, Map<string, string>>;

/** 같은 CVE를 뒤의 릴리스 노트에서 또 언급해도 그 계열의 첫 수정 버전만 쓴다. */
export function redisReleaseFixes(releases: RedisRelease[], scheme: VersionScheme): RedisFixes {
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

const SECURITY_HEADING = /^\W*security(?:\s+fix(?:es)?)?\W*$/i;
const HEADING = /^(?:#|\*\*|=|-{3}|[A-Z][\w ,/]*:?$)/;
const BULLET = /^\s*[-*]\s+(.+)$/;
/** 선택 모듈의 수정. 집계 범위(redis-server) 밖이다. */
const MODULE =
	/^(?:Redis(?:Bloom|JSON|TimeSeries|Search)|RediSearch|TimeSeries|Bloom|JSON|Query Engine)\b|\b(?:RedisBloom|RediSearch|TopK|T-?Digest|CMSketch|Cuckoo|Bloom filter)\b/i;

/** 계열마다 PR 번호와 강조 표시만 다르게 적은 같은 수정을 알아보는 글. */
const fixText = (text: string) =>
	text
		.replace(/^(?:[\w/-]*#\d+,?\s+|\(CVE-\d{4}-\d+\)\s*)+/, '')
		.replace(/\s*\((?:MOD|RED)-\d+\)/g, '')
		.trim();
const fixKey = (text: string) => fixText(text).replace(/[`.\s]+/g, ' ').trim().toLowerCase();

function securityItems(body: string): string[] {
	const items: string[] = [];
	let inSecurity = false;
	for (const line of body.split(/\r?\n/)) {
		if (SECURITY_HEADING.test(line)) inSecurity = true;
		else if (HEADING.test(line)) inSecurity = false;
		else if (inSecurity) {
			const item = BULLET.exec(line)?.[1];
			if (item) items.push(item.trim());
		}
	}
	return items;
}

/**
 * 릴리스 노트의 보안 항목 가운데 서버의 수정. CVE 번호가 없으면 가장 먼저 나온 릴리스와
 * 그 안에서의 순서로 이름을 붙인다(`redis-8.12.2-1`).
 */
export function redisSecurityFixes(
	releases: RedisRelease[],
	scheme: VersionScheme
): ReleaseFix[] {
	const byText = new Map<string, ReleaseFix>();
	const ordered = releases
		.filter(({ draft, prerelease }) => !draft && !prerelease)
		.flatMap((release) => {
			const version = scheme.normalize(release.tag_name);
			return version ? [{ ...release, version }] : [];
		})
		.sort(
			(a, b) =>
				(a.published_at ?? '').slice(0, 10).localeCompare((b.published_at ?? '').slice(0, 10)) ||
				scheme.compare(b.version, a.version)
		);
	for (const { version, html_url = RELEASES, published_at = '', body } of ordered) {
		securityItems(body ?? '').forEach((item, index) => {
			if (MODULE.test(item)) return;
			const cve = item.match(CVES)?.[0];
			const key = cve ?? fixKey(item);
			const known = byText.get(key);
			if (known) known.fixed.push(version);
			else {
				byText.set(key, {
					id: cve ?? `redis-${version}-${index + 1}`,
					text: fixText(item),
					url: html_url,
					published: published_at.slice(0, 10),
					fixed: [version]
				});
			}
		});
	}
	return [...byText.values()];
}

let releases: Promise<RedisRelease[]> | undefined;

export function loadRedisReleases(): Promise<RedisRelease[]> {
	releases ??= (async () => {
		const all: RedisRelease[] = [];
		for (let page = 1; ; page++) {
			const batch = await requestJson<RedisRelease[]>(
				`${RELEASES}?per_page=${PAGE_SIZE}&page=${page}`,
				{ headers: githubHeaders }
			);
			all.push(...batch);
			if (batch.length < PAGE_SIZE) return all;
		}
	})();
	return releases;
}

export function loadRedisFixes(scheme: VersionScheme): Promise<RedisFixes> {
	fixes ??= loadRedisReleases().then((all) => {
		const found = redisReleaseFixes(all, scheme);
		if (!found.size) throw new Error('Redis 릴리스 노트에서 CVE를 찾지 못했다');
		return found;
	});
	return fixes;
}
