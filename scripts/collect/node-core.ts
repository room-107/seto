import semver from 'semver';
import type { Interval } from '#lib/data/types.ts';
import { toCveIntervals } from '#lib/judge/cve-record.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import type { CveRecord } from './cve-list.ts';
import { githubHeaders, requestJson } from './http.ts';

/**
 * Node.js 보안 그룹이 관리하는 Node.js 본체의 취약점 목록.
 * 항목마다 취약한 계열(`22.x || 24.x`)과 고친 버전(`^22.23.4 || ^24.22.1`)이 적혀 있다.
 * 옛 CVE 기록은 계열만 적고 고친 버전을 적지 않아서, 범위는 이 목록에서 얻는다.
 * Node.js에 든 다른 라이브러리(OpenSSL, Brotli)의 취약점도 Node.js 버전으로 적혀 있다.
 *
 * 취약점마다 파일이 하나씩 있다. 이를 모은 index.json은 몇 주씩 늦게 갱신되므로 읽지 않는다.
 * (2026-12-23에 개별 파일 236개 중 32개가 합본에 없었다.)
 */

const LIST_URL = 'https://api.github.com/repos/nodejs/security-wg/contents/vuln/core';

export type NodeCoreEntry = {
	cve?: string[];
	vulnerable?: string;
	patched?: string;
	ref?: string;
	description?: string;
	overview?: string;
	severity?: string;
};

/** 목록 폴더에서 취약점 하나씩 적은 파일의 주소. */
export function entryFiles(files: { name: string; download_url: string }[]): string[] {
	const urls = files.filter(({ name }) => /^\d+\.json$/.test(name)).map((file) => file.download_url);
	if (!urls.length) throw new Error('Node.js 취약점 목록에서 개별 파일을 찾지 못했다');
	return urls;
}

let loading: Promise<NodeCoreEntry[]> | undefined;

export function loadNodeCore(): Promise<NodeCoreEntry[]> {
	loading ??= requestJson<{ name: string; download_url: string }[]>(LIST_URL, {
		headers: githubHeaders
	}).then((files) => Promise.all(entryFiles(files).map((url) => requestJson<NodeCoreEntry>(url))));
	return loading;
}

/**
 * CVE 기록이 적은 Node.js의 범위. 목록에 아직 올라오지 않은 취약점을 채울 때 쓴다.
 * 같은 기관이 다른 제품의 번호도 내므로 제조사와 제품 이름이 모두 맞을 때만 읽고,
 * 일부만 읽히면 범위가 실제보다 좁아지므로 쓰지 않는다.
 */
export function nodeRecordRanges(
	record: CveRecord | undefined,
	scheme: VersionScheme
): Interval[] | undefined {
	if (record?.cveMetadata.state !== 'PUBLISHED') return undefined;
	const entries = (record.containers.cna.affected ?? []).filter(
		({ vendor, product }) => vendor?.toLowerCase() === 'nodejs' && product?.toLowerCase() === 'node'
	);
	const { intervals, unparsed } = toCveIntervals(
		entries.flatMap((entry) => entry.versions ?? []),
		scheme
	);
	return unparsed.length || !intervals.length ? undefined : intervals;
}

/** 취약한 계열에 들고 고친 버전보다 낮으면 영향받는다. 표기를 읽을 수 없으면 영향 없음으로 본다. */
export function isNodeAffected(version: string, entry: NodeCoreEntry): boolean {
	const parsed = semver.coerce(version)?.version;
	if (!parsed || !entry.vulnerable || !semver.validRange(entry.vulnerable)) return false;
	if (!semver.satisfies(parsed, entry.vulnerable)) return false;
	return !(entry.patched && semver.validRange(entry.patched) && semver.satisfies(parsed, entry.patched));
}
