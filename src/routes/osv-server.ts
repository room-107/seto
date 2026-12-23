import type { Page, Request, Route } from '@playwright/test';

/** 화면 테스트에서 OSV와 deps.dev 대신 답하는 서버. */

export const CORS = { 'access-control-allow-origin': '*' };

type OsvQuery = { package: { name: string }; version: string; page_token?: string };

export type OsvAnswers = {
	/** `이름@버전`마다 걸린 취약점. 배열 하나가 한 쪽이다. */
	ids?: Record<string, string[][]>;
	records?: object[];
	/** 공개된 `이름@버전`. all이면 묻는 것이 모두 공개된 것이다. */
	published?: string[] | 'all';
};

/** OSV와 deps.dev 대신 답하고, 받은 요청을 모아 돌려준다. down이면 모두 실패한다. */
export async function serveOsv(
	page: Page,
	{ ids = {}, records = [], published = [] }: OsvAnswers = {}
) {
	const server = { sent: [] as string[], down: false };
	const answer = (find: (request: Request) => object) => async (route: Route) => {
		const request = route.request();
		server.sent.push(`${request.url()} ${request.postData() ?? ''}`);
		await route.fulfill(
			server.down
				? { status: 503, headers: CORS, json: {} }
				: { headers: CORS, json: find(request) }
		);
	};
	await page.route(
		'https://api.osv.dev/v1/querybatch',
		answer((request) => ({
			results: (request.postDataJSON().queries as OsvQuery[]).map((query) => {
				const pages = ids[`${query.package.name}@${query.version}`] ?? [];
				const at = Number(query.page_token ?? 0);
				return {
					...(pages[at] ? { vulns: pages[at].map((id) => ({ id })) } : {}),
					...(at + 1 < pages.length ? { next_page_token: String(at + 1) } : {})
				};
			})
		}))
	);
	await page.route(
		'https://api.osv.dev/v1/vulns/*',
		answer(
			(request) =>
				records.find((each) => 'id' in each && request.url().endsWith(`/${each.id}`)) ?? {}
		)
	);
	await page.route(
		'https://api.deps.dev/**',
		answer((request) => ({
			responses: (
				request.postDataJSON().requests as { versionKey: { name: string; version: string } }[]
			).map((each) => ({
				request: each,
				...(published === 'all' ||
				published.includes(`${each.versionKey.name}@${each.versionKey.version}`)
					? { version: each }
					: {})
			}))
		}))
	);
	return server;
}
