import type { OsvVulnerability } from '#lib/judge/osv.ts';
import { requestJson } from './http.ts';

const QUERY_URL = 'https://api.osv.dev/v1/query';

type QueryResponse = { vulns?: OsvVulnerability[]; next_page_token?: string };

async function query(body: Record<string, unknown>): Promise<OsvVulnerability[]> {
	const vulns: OsvVulnerability[] = [];
	let pageToken: string | undefined;
	do {
		const page = await requestJson<QueryResponse>(QUERY_URL, {
			method: 'POST',
			body: JSON.stringify({ ...body, page_token: pageToken })
		});
		vulns.push(...(page.vulns ?? []));
		pageToken = page.next_page_token;
	} while (pageToken);
	return vulns;
}

/** 패키지에 등록된 취약점 전부. */
export function queryPackage(ecosystem: string, name: string): Promise<OsvVulnerability[]> {
	return query({ package: { ecosystem, name } });
}

/** OSV가 그 버전에 해당한다고 답하는 취약점. 검증에 쓴다. */
export function queryVersion(
	ecosystem: string,
	name: string,
	version: string
): Promise<OsvVulnerability[]> {
	return query({ package: { ecosystem, name }, version });
}
