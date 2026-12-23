import { expect, test, type Page } from '@playwright/test';
import type { PackageData } from '#lib/data/types.ts';

// wrangler로 띄운 서버에서 돈다. 정적 서버의 긴 링크는 check.e2e.ts가 본다.
const API = '**/api/share';

/** 제품마다 가장 새 버전. 수집할 때마다 달라져 데이터에서 읽는다. */
async function stackOf(page: Page, ...paths: string[]): Promise<string> {
	const products = await Promise.all(
		paths.map(async (path): Promise<string> => {
			const data: PackageData = await (await page.request.get(`/data/${path}.json`)).json();
			return `${data.slug}@${data.versions[0].version}`;
		})
	);
	return `v=1&s=${products.join(',')}&n=${products.length}`;
}

const rows = (page: Page) => page.locator('main table').first().locator('tbody tr');
const shareButton = (page: Page) =>
	page.getByRole('main').getByRole('button', { name: '공유', exact: true });
const copyButton = (page: Page) => page.getByRole('button', { name: '링크 복사' });
const link = (page: Page) => page.getByRole('dialog').getByText(/https?:/);
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

const choose = async (page: Page, select: string, option: string) => {
	await page.getByRole('combobox', { name: select, exact: true }).click();
	await page.getByRole('option', { name: option }).click();
};

const SHORT = /^http:\/\/localhost:4174\/s\/[1-9A-Za-z]{8}$/;

test.use({ locale: 'ko-KR', permissions: ['clipboard-read', 'clipboard-write'] });

test.describe('짧은 공유 링크', () => {
	test('누를 때만 저장하고, 받은 사람은 제 언어로 같은 스택을 본다', async ({ page, browser }) => {
		const stack = await stackOf(page, 'npm/next', 'npm/react', 'db/postgresql');
		const sent: string[] = [];
		page.on('request', (request) => {
			if (request.url().includes('/api/')) sent.push(`${request.method()} ${request.postData()}`);
		});
		await page.goto(`/ko/check#${stack}`);
		await expect(rows(page)).toHaveCount(3);
		await page.waitForLoadState('networkidle');
		expect(sent).toEqual([]);

		await shareButton(page).click();
		await expect(link(page)).toHaveText(SHORT);
		const short = await link(page).innerText();
		await copyButton(page).click();
		await expect(page.getByRole('status').filter({ hasText: '링크를 복사했습니다.' })).toBeVisible();
		expect(await clipboard(page)).toBe(short);
		expect(sent).toHaveLength(1);

		const id = short.slice(-8);
		for (const [locale, lang, title] of [
			['ko-KR', 'ko', '공유받은 점검 결과'],
			['en-US', 'en', 'Shared result'],
			['ja-JP', 'ja', '共有された点検結果'],
			['fr-FR', 'en', 'Shared result']
		]) {
			const context = await browser.newContext({ locale });
			const received = await context.newPage();
			await received.goto(short);
			await expect(received.getByRole('heading', { level: 1 })).toHaveText(title);
			await expect(rows(received)).toHaveCount(3);
			expect(new URL(received.url()).pathname).toBe(`/${lang}/check`);
			expect(new URL(received.url()).search).toBe(`?s=${id}`);
			expect(new URL(received.url()).hash).toBe('');
			await context.close();
		}
	});

	test('전에 고른 언어가 브라우저 언어보다 먼저고, 뒤로 가면 링크 앞의 화면이다', async ({
		page
	}) => {
		const stack = await stackOf(page, 'npm/next');
		await page.goto(`/ko/check#${stack}`);
		await shareButton(page).click();
		const short = await link(page).innerText();
		await page.keyboard.press('Escape');
		await choose(page, '화면 언어', '日本語');
		await expect(page).toHaveURL(/\/ja\/check/);

		await page.goto('/ja');
		await page.goto(short);
		await expect(page).toHaveURL(/\/ja\/check\?s=/);
		await expect(rows(page)).toHaveCount(1);
		await page.goBack();
		await expect(page).toHaveURL(/\/ja$/);
	});

	test('받은 화면에서 필터와 언어를 바꿔도 번호가 남고, 다시 공유하면 같은 주소다', async ({
		page
	}) => {
		const stack = await stackOf(page, 'npm/next', 'db/postgresql');
		await page.goto(`/ko/check#${stack}`);
		await shareButton(page).click();
		const short = await link(page).innerText();

		let loads = 0;
		page.on('request', (request) => {
			if (/\/api\/share\/./.test(request.url())) loads++;
		});
		await page.goto(short);
		await expect(rows(page)).toHaveCount(2);
		await choose(page, '종류', '데이터베이스·서버');
		await expect(rows(page)).toHaveCount(1);
		expect(loads).toBe(1);

		await choose(page, '화면 언어', 'English');
		await expect(page).toHaveURL(/\/en\/check\?s=\w{8}&kind=server$/);
		await expect(rows(page)).toHaveCount(1);
		await page.getByRole('main').getByRole('button', { name: 'Share', exact: true }).click();
		await expect(link(page)).toHaveText(short);
	});

	test('저장이 끝나기 전에 복사를 눌러도 짧은 주소가 복사된다', async ({ page }) => {
		await page.goto(`/ko/check#${await stackOf(page, 'npm/next')}`);
		await page.route(API, async (route) => {
			await new Promise((done) => setTimeout(done, 800));
			await route.continue();
		});
		await shareButton(page).click();
		await copyButton(page).click();
		await expect(link(page)).toHaveCount(0);
		await expect(page.getByRole('dialog')).toHaveCount(0);
		expect(await clipboard(page)).toMatch(SHORT);
	});

	for (const [title, answer] of [
		['연결되지 않으면', 'abort'],
		['서버가 실패하면', 'fail'],
		['서버가 답하지 않으면', 'hang']
	]) {
		test(`${title} 긴 주소를 복사한다`, async ({ page }) => {
			const stack = await stackOf(page, 'npm/next');
			await page.goto(`/ko/check#${stack}`);
			await page.route(API, (route) => {
				if (answer === 'abort') return route.abort();
				if (answer === 'fail') return route.fulfill({ status: 503, json: { error: 'storage' } });
			});
			await shareButton(page).click();
			await copyButton(page).click();
			await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 10_000 });
			expect(await clipboard(page)).toMatch(new RegExp(`/ko/check#${stack.replace('+', '\\+')}$`));
			await page.unrouteAll({ behavior: 'ignoreErrors' });
		});
	}

	test('글을 먼저 맡길 수 없는 브라우저에서는 기다렸다가 복사한다', async ({ page }) => {
		await page.addInitScript(() => Reflect.deleteProperty(window, 'ClipboardItem'));
		await page.goto(`/ko/check#${await stackOf(page, 'npm/next')}`);
		await shareButton(page).click();
		await copyButton(page).click();
		await expect(page.getByRole('dialog')).toHaveCount(0);
		expect(await clipboard(page)).toMatch(SHORT);
	});

	test('복사를 막는 브라우저에서는 링크를 골라 둔다', async ({ page }) => {
		await page.addInitScript(() => {
			const refuse = () => Promise.reject(new DOMException('', 'NotAllowedError'));
			Object.assign(Clipboard.prototype, { write: refuse, writeText: refuse });
		});
		await page.goto(`/ko/check#${await stackOf(page, 'npm/next')}`);
		await shareButton(page).click();
		await copyButton(page).click();
		await expect
			.poll(() => page.evaluate(() => getSelection()?.toString().trim()))
			.toMatch(SHORT);
	});

	test('없는 번호와 손댄 번호는 읽을 수 없다고 적고, 받지 못하면 다시 시도하라고 적는다', async ({
		page
	}) => {
		for (const id of ['zzzzzzzz', 'a', '..%2Fstack']) {
			await page.goto(`/s/${id}`);
			await expect(page.getByRole('alert')).toContainText('링크를 읽을 수 없습니다.');
		}
		await page.route(`${API}/*`, (route) => route.fulfill({ status: 503, json: {} }));
		await page.goto('/ko/check?s=zzzzzzzz');
		await expect(page.getByRole('alert')).toContainText('잠시 뒤에 다시 시도하세요.');
		await page.unrouteAll();
		// 저장된 글이 형식에 맞지 않아도 화면은 읽은 것만 믿는다.
		await page.route(`${API}/*`, (route) => route.fulfill({ json: { stack: '<b>글</b>' } }));
		await page.goto('/ko/check?s=yyyyyyyy');
		await expect(page.getByRole('alert')).toContainText('링크를 읽을 수 없습니다.');
	});

	test('형식과 크기, 메서드, 보낸 사이트를 서버에서 확인한다', async ({ request }) => {
		const origin = 'http://localhost:4174';
		const send = (method: string, data: string, headers: Record<string, string> = { origin }) =>
			request.fetch('/api/share', { method, headers, data });
		const status = async (response: ReturnType<typeof send>) => (await response).status();
		const stack = 'v=1&s=next@15.1.2&n=1';
		expect(await status(send('POST', stack))).toBe(200);
		expect(await status(send('POST', '<h1>글</h1>'))).toBe(400);
		expect(await status(send('POST', 'a'.repeat(70_000)))).toBe(413);
		expect(await status(send('POST', stack, { origin: 'https://other.example' }))).toBe(403);
		expect(await status(send('PUT', stack))).toBe(405);
		expect((await request.get('/api/share')).status()).toBe(405);
		expect((await request.get('/api/share')).headers()['content-type']).toContain('json');
	});

	test('미리 만든 화면은 검색에 올리지 않고, 번호가 달라도 같은 화면이다', async ({ request }) => {
		const response = await request.get('/s/abcdefgh', { maxRedirects: 0 });
		expect(response.status()).toBe(200);
		const html = await response.text();
		expect(html).toContain('content="noindex"');
		expect(html).toContain('property="og:title"');
		expect(html).not.toContain('og:url');
	});

	test('Cloudflare가 옛 주소 규칙을 끝까지 읽는다', async ({ request }) => {
		for (const [from, to] of [
			['/ja/keycloak-services', '/ja/keycloak'],
			['/ja/go/vault', '/ja/vault'],
			['/ja/npm/next', '/ja/next']
		]) {
			const response = await request.get(from, { maxRedirects: 0 });
			expect(response.status()).toBe(301);
			expect(response.headers().location).toBe(to);
		}
	});
});
