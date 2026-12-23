import type { DbSource } from '../../seto.config.ts';
import { requestJson } from './http.ts';

/** NVD API 2.0. 키 없이는 30초에 5번까지라서 한 번에 하나씩 간격을 두고 부른다. */

const API_URL = 'https://services.nvd.nist.gov/rest/json/cves/2.0';
const API_KEY = process.env.NVD_API_KEY;
const INTERVAL_MS = API_KEY ? 700 : 6500;
const PAGE_SIZE = 2000;

export type NvdCvssData = { version: string; baseScore: number; baseSeverity?: string };

export type NvdCpeMatch = {
	vulnerable: boolean;
	criteria: string;
	versionStartIncluding?: string;
	versionStartExcluding?: string;
	versionEndIncluding?: string;
	versionEndExcluding?: string;
};

export type NvdCve = {
	id: string;
	vulnStatus?: string;
	references?: { url: string }[];
	metrics?: Record<string, { cvssData: NvdCvssData; baseSeverity?: string }[]>;
	configurations?: { nodes: { cpeMatch?: NvdCpeMatch[] }[] }[];
};

type Page = { totalResults: number; vulnerabilities: { cve: NvdCve }[] };

let queue: Promise<unknown> = Promise.resolve();
let lastCall = 0;

function throttled<T>(task: () => Promise<T>): Promise<T> {
	const run = queue.then(async () => {
		const wait = lastCall + INTERVAL_MS - Date.now();
		if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
		try {
			return await task();
		} finally {
			lastCall = Date.now();
		}
	});
	queue = run.catch(() => undefined);
	return run;
}

/**
 * 조건에 맞는 CVE 전부. query는 `virtualMatchString=...` 같은 검색 조건이다.
 * 건수가 많을 때는 pick으로 쓸 값만 남긴다. 기록을 통째로 들고 있으면 메모리를 많이 쓴다.
 */
export async function searchNvd(query: Record<string, string>): Promise<NvdCve[]>;
export async function searchNvd<T>(
	query: Record<string, string>,
	pick: (cve: NvdCve) => T
): Promise<T[]>;
export async function searchNvd<T>(
	query: Record<string, string>,
	pick?: (cve: NvdCve) => T
): Promise<(T | NvdCve)[]> {
	const found: (T | NvdCve)[] = [];
	let total = Infinity;
	while (found.length < total) {
		const params = new URLSearchParams({
			...query,
			resultsPerPage: String(PAGE_SIZE),
			startIndex: String(found.length)
		});
		const page = await throttled(() =>
			requestJson<Page>(`${API_URL}?${params}`, API_KEY ? { headers: { apiKey: API_KEY } } : {})
		);
		total = page.totalResults;
		if (!page.vulnerabilities.length) break;
		found.push(...page.vulnerabilities.map((item) => (pick ? pick(item.cve) : item.cve)));
	}
	return found;
}

/** 제품의 CVE. CPE와 번호를 낸 기관 양쪽으로 찾는다. */
export async function searchProduct({
	cpes,
	cnas
}: Pick<DbSource, 'cpes' | 'cnas'>): Promise<Map<string, NvdCve>> {
	const queries = [
		...cpes.map((cpe) => ({ virtualMatchString: `cpe:2.3:a:${cpe}` })),
		...cnas.map(({ source: sourceIdentifier, keyword }) => ({
			sourceIdentifier,
			...(keyword ? { keywordSearch: keyword } : {})
		}))
	];
	const found = new Map<string, NvdCve>();
	for (const query of queries) {
		for (const cve of await searchNvd(query)) found.set(cve.id, cve);
	}
	return found;
}
