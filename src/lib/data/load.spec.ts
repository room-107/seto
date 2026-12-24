import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GIVE_UP_AFTER, RETRY_AFTER, loadJson } from './load.ts';

const URL = '/data/npm/next.json';

type Answer = { after: number; status?: number; body?: unknown } | { failAfter: number };

/** 요청마다 정해 둔 시간에 답하는 서버. 끊은 요청은 실제 fetch처럼 실패한다. */
function serve(...answers: (Answer | 'silent')[]) {
	const requests: RequestInit[] = [];
	const fetcher = vi.fn((_url: string, init: RequestInit) => {
		const answer = answers[requests.length];
		requests.push(init);
		return new Promise<Response>((resolve, reject) => {
			init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
			if (!answer || answer === 'silent') return;
			if ('failAfter' in answer) {
				setTimeout(() => reject(new TypeError('Failed to fetch')), answer.failAfter);
				return;
			}
			const { after, status = 200, body } = answer;
			setTimeout(() => resolve(Response.json(body ?? null, { status })), after);
		});
	});
	vi.stubGlobal('fetch', fetcher);
	return requests;
}

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('loadJson', () => {
	it('제때 답하면 한 번만 요청한다', async () => {
		const requests = serve({ after: 100, body: 'first' });
		const loading = loadJson(URL);
		await vi.advanceTimersByTimeAsync(RETRY_AFTER * 2);
		await expect(loading).resolves.toBe('first');
		expect(requests).toHaveLength(1);
	});

	it('답이 없으면 캐시를 거치지 않고 한 번 더 요청해 그 답을 쓰고, 멈춘 요청은 끊는다', async () => {
		const requests = serve('silent', { after: 100, body: 'second' });
		const loading = loadJson(URL);
		await vi.advanceTimersByTimeAsync(RETRY_AFTER + 100);
		await expect(loading).resolves.toBe('second');
		expect(requests[1].cache).toBe('no-store');
		expect(requests[0].signal?.aborted).toBe(true);
	});

	it('늦은 첫 답이 먼저 오면 그것을 쓴다', async () => {
		serve({ after: RETRY_AFTER + 50, body: 'first' }, { after: 1000, body: 'second' });
		const loading = loadJson(URL);
		await vi.advanceTimersByTimeAsync(RETRY_AFTER + 50);
		await expect(loading).resolves.toBe('first');
	});

	it('늦은 요청 하나가 실패해도 다른 쪽을 기다린다', async () => {
		serve({ failAfter: RETRY_AFTER + 50 }, { after: 1000, body: 'second' });
		const loading = loadJson(URL);
		await vi.advanceTimersByTimeAsync(RETRY_AFTER + 1000);
		await expect(loading).resolves.toBe('second');
	});

	it.each([
		['연결되지 않으면', { failAfter: 10 }],
		['없는 파일이면', { after: 10, status: 404 }]
	])('%s 기다리지 않고 실패한다', async (_name, answer) => {
		const requests = serve(answer);
		const loading = expect(loadJson(URL)).rejects.toThrow();
		await vi.advanceTimersByTimeAsync(10);
		await loading;
		expect(requests).toHaveLength(1);
	});

	it('두 번 다 답이 없으면 끝없이 기다리지 않고 실패한다', async () => {
		serve('silent', 'silent');
		const loading = expect(loadJson(URL)).rejects.toThrow();
		await vi.advanceTimersByTimeAsync(GIVE_UP_AFTER);
		await loading;
	});
});
