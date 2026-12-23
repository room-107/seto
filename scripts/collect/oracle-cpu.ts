import { request } from './http.ts';

const INDEX = 'https://www.oracle.com/security-alerts/';
let loading: Promise<{ url: string; html: string }[]> | undefined;

export function oracleTableRows(html: string): string[][] {
	return [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(([, row]) =>
		[...row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map(([, cell]) =>
			cell.replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim()
		)
	);
}

/** Oracle가 공개 목록에 링크한 최근 CPU 및 월간 CSPU만 받는다. */
export function oracleCpuUrls(html: string, firstYear: number): string[] {
	const paths = [...html.matchAll(/href=["'](\/security-alerts\/(?:cpu|cspu)[a-z]{3}(\d{4})\.html)["']/gi)];
	return [...new Set(paths
		.filter(([, , year]) => Number(year) >= firstYear)
		.map(([, path]) => new URL(path, INDEX).href))];
}

export function loadOracleCpuPages(): Promise<{ url: string; html: string }[]> {
	loading ??= (async () => {
		// Oracle 공개 공지는 HTTP 클라이언트가 기본으로 보내는 사용자 에이전트로 요청한다.
		const text = async (url: string) => (await request(url, {}, { identify: false })).text();
		const urls = oracleCpuUrls(await text(INDEX), new Date().getFullYear() - 2);
		if (!urls.length) throw new Error('Oracle 공개 목록에서 CPU/CSPU를 찾지 못했다');
		return Promise.all(urls.map(async (url) => ({ url, html: await text(url) })));
	})();
	return loading;
}
