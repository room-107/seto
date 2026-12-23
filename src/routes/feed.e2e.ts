import { expect, test, type Page } from '@playwright/test';
import type { PackageData } from '#lib/data/types.ts';
import { MAX_ITEMS } from '#lib/feed/channel.ts';

/** 피드를 브라우저의 XML 해석기로 읽는다. 문법이 틀리면 parsererror가 생긴다. */
async function readFeed(page: Page, path: string) {
	const response = await page.request.get(path);
	expect(response.status(), path).toBe(200);
	expect(response.headers()['content-type']).toContain('xml');
	return page.evaluate((xml) => {
		const feed = new DOMParser().parseFromString(xml, 'application/xml');
		const text = (parent: Element, name: string) => parent.querySelector(name)?.textContent ?? '';
		return {
			error: feed.querySelector('parsererror')?.textContent,
			title: text(feed.documentElement, 'channel > title'),
			items: [...feed.querySelectorAll('item')].map((item) => ({
				title: text(item, 'title'),
				link: text(item, 'link'),
				guid: text(item, 'guid')
			}))
		};
	}, await response.text());
}

test.describe('새 취약점 구독', () => {
	test('구독 버튼이 피드 주소와 Slack 명령을 보여주고 복사한다', async ({ page, context }) => {
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
		await page.goto('/ko/spring-boot');
		await page.getByRole('button', { name: '구독', exact: true }).click();
		const dialog = page.getByRole('dialog');
		const url = 'https://seto-no2.pages.dev/ko/spring-boot/feed.xml';
		await expect(dialog.getByLabel('RSS 구독 앱에 넣을 주소')).toHaveValue(url);
		await expect(dialog).toContainText('선택 모듈과 관련 패키지의 취약점은 넣지 않습니다.');
		await dialog.getByRole('button', { name: '복사', exact: true }).nth(1).click();
		await expect(dialog.getByRole('button', { name: '복사됨' })).toBeVisible();
		expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`/feed subscribe ${url}`);
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
	});

	for (const lang of ['ko', 'en', 'ja']) {
		test(`/${lang} 화면은 자기 언어의 피드를 알리고, 항목의 링크는 그 상세를 연다`, async ({ page }) => {
			await page.goto(`/${lang}/next`);
			const href = await page
				.locator('link[rel="alternate"][type="application/rss+xml"]')
				.getAttribute('href');
			expect(new URL(href ?? '').pathname).toBe(`/${lang}/next/feed.xml`);

			const data: PackageData = await (await page.request.get('/data/npm/next.json')).json();
			const feed = await readFeed(page, `/${lang}/next/feed.xml`);
			expect(feed.error).toBeUndefined();
			expect(feed.items).toHaveLength(Math.min(MAX_ITEMS, data.vulnerabilities.length));
			expect(new Set(feed.items.map(({ guid }) => guid)).size).toBe(feed.items.length);

			const [first] = feed.items;
			const link = new URL(first.link);
			await page.goto(`${link.pathname}${link.search}`);
			const id = link.searchParams.get('cve') ?? '';
			await expect(page.getByRole('dialog').getByRole('heading', { level: 2 })).toHaveText(id);
			expect(first.title).toContain(id);
		});
	}

	test('취약점이 없는 패키지와 스코프가 붙은 패키지에도 피드가 있다', async ({ page }) => {
		const index = await (await page.request.get('/data/index.json')).json();
		const clean = index.packages.find((item: { total: number }) => !item.total);
		await page.goto('/ko');
		expect((await readFeed(page, `/ko/${clean.slug}/feed.xml`)).items).toHaveLength(0);
		expect((await readFeed(page, '/ko/@sveltejs/kit/feed.xml')).title).toContain('@sveltejs/kit');
	});
});
