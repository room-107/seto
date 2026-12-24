/** 이만큼 기다려도 답이 시작되지 않으면 같은 것을 한 번 더 요청한다. */
export const RETRY_AFTER = 2500;

/** 이만큼 지나도 다 받지 못하면 실패로 본다. */
export const GIVE_UP_AFTER = 20_000;

/**
 * 사이트의 JSON을 받는다. 배포한 직후처럼 요청 하나가 멈춰 있으면 하나를 더 보내 먼저 답한 쪽을 쓴다.
 * 처음 요청은 끊지 않는다. 연결이 느린 사람은 기다리던 답을 그대로 받는다.
 */
export async function loadJson<T>(url: string): Promise<T> {
	const controller = new AbortController();
	const { signal } = controller;
	const limit = setTimeout(() => controller.abort(), GIVE_UP_AFTER);
	let patience: ReturnType<typeof setTimeout> | undefined;
	try {
		const first = fetch(url, { signal });
		const late = new Promise<true>((resolve) => {
			patience = setTimeout(() => resolve(true), RETRY_AFTER);
		});
		const isLate = await Promise.race([first.then(() => false), late]);
		// 같은 주소를 캐시로 받으면 브라우저가 멈춘 요청이 끝나기를 같이 기다린다.
		const response = await (isLate
			? Promise.any([first, fetch(url, { signal, cache: 'no-store' })])
			: first);
		if (!response.ok) throw new Error(`${response.status} ${url}`);
		return await response.json();
	} finally {
		clearTimeout(patience);
		clearTimeout(limit);
		// 다 받았으면 남은 요청을 끊는다.
		controller.abort();
	}
}
