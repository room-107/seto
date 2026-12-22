import semver from 'semver';
import { requestJson } from './http.ts';

/**
 * Node.js 보안 그룹이 관리하는 Node.js 본체의 취약점 목록.
 * 항목마다 취약한 계열(`22.x || 24.x`)과 고친 버전(`^22.23.4 || ^24.22.1`)이 적혀 있다.
 * Node.js의 CVE 기록은 계열만 적고 고친 버전을 적지 않아서, 범위는 이 목록에서 얻는다.
 * Node.js에 든 다른 라이브러리(OpenSSL, Brotli)의 취약점도 Node.js 버전으로 적혀 있다.
 */

const INDEX_URL = 'https://raw.githubusercontent.com/nodejs/security-wg/main/vuln/core/index.json';

export type NodeCoreEntry = {
	cve?: string[];
	vulnerable?: string;
	patched?: string;
	ref?: string;
	description?: string;
	overview?: string;
	severity?: string;
};

let loading: Promise<NodeCoreEntry[]> | undefined;

export function loadNodeCore(): Promise<NodeCoreEntry[]> {
	loading ??= requestJson<Record<string, NodeCoreEntry>>(INDEX_URL).then((index) =>
		Object.values(index)
	);
	return loading;
}

/** 취약한 계열에 들고 고친 버전보다 낮으면 영향받는다. 표기를 읽을 수 없으면 영향 없음으로 본다. */
export function isNodeAffected(version: string, entry: NodeCoreEntry): boolean {
	const parsed = semver.coerce(version)?.version;
	if (!parsed || !entry.vulnerable || !semver.validRange(entry.vulnerable)) return false;
	if (!semver.satisfies(parsed, entry.vulnerable)) return false;
	return !(entry.patched && semver.validRange(entry.patched) && semver.satisfies(parsed, entry.patched));
}
