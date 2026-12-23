const MAX_CONCURRENT = 6;
const ATTEMPTS = 4;
/** crates.io처럼 연락처가 있는 이름을 요구하는 곳이 있어 사이트 주소를 붙인다. */
const USER_AGENT = 'seto-collector (https://seto-no2.pages.dev)';

let active = 0;
const waiting: (() => void)[] = [];

async function withSlot<T>(task: () => Promise<T>): Promise<T> {
	if (active >= MAX_CONCURRENT) await new Promise<void>((resolve) => waiting.push(resolve));
	active++;
	try {
		return await task();
	} finally {
		active--;
		waiting.shift()?.();
	}
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class HttpError extends Error {
	readonly status: number;

	constructor(status: number, url: string) {
		super(`${status} ${url}`);
		this.status = status;
	}
}

/** 동시 요청 수를 제한하고, 일시적인 실패(네트워크, 429, 5xx)는 간격을 늘려 가며 다시 시도한다. */
export async function request(
	url: string,
	init: RequestInit = {},
	{ identify = true } = {}
): Promise<Response> {
	return withSlot(async () => {
		let lastError: unknown;
		for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
			if (attempt > 0) await sleep(500 * 2 ** attempt);
			try {
				const response = await fetch(url, {
					...init,
					headers: identify ? { 'user-agent': USER_AGENT, ...init.headers } : init.headers,
					signal: AbortSignal.timeout(60_000)
				});
				if (response.ok) return response;
				lastError = new HttpError(response.status, url);
				if (response.status !== 429 && response.status < 500) break;
			} catch (error) {
				lastError = error;
			}
		}
		throw lastError;
	});
}

export async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
	return (await request(url, init)).json() as Promise<T>;
}

export const githubHeaders = {
	accept: 'application/vnd.github+json',
	// 토큰 없이는 한 시간에 60번까지다. 자동 갱신에서는 저장소 토큰을 넣는다.
	...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {})
};
