import type { Page } from '@playwright/test';

/**
 * 화면에 그려진 첫 표의 줄 수가 바뀐 기록을 모은다. 표가 없거나 스켈레톤이면 0이다.
 * 페이지를 열기 전에 부르고, 돌려받은 함수로 그때까지의 기록을 읽는다.
 */
export async function countChanges(page: Page): Promise<() => Promise<number[]>> {
	await page.addInitScript(() => {
		const counts = [0];
		Object.assign(window, { rowCounts: counts });
		new MutationObserver(() => {
			const table = document.querySelector('main .table-scroll');
			const count = table?.querySelectorAll('tbody td.key').length ?? 0;
			if (count !== counts.at(-1)) counts.push(count);
		}).observe(document, { childList: true, subtree: true });
	});
	return () => page.evaluate(() => (window as unknown as { rowCounts: number[] }).rowCounts);
}
