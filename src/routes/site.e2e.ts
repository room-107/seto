import { expect, test, type Locator, type Page } from '@playwright/test';

const versionRows = (page: Page) => page.locator('.table-scroll.panel tbody tr');

/** 표는 데이터를 받은 뒤에 그려진다. 첫 줄이 보일 때까지 기다렸다가 센다. */
async function countRows(rows: Locator): Promise<number> {
	await expect(rows.first()).toBeVisible();
	return rows.count();
}

/** 디자인 시스템의 선택 상자에서 항목을 고른다. */
async function choose(page: Page, label: string, option: string) {
	await page.getByRole('combobox', { name: label, exact: true }).click();
	await page.getByRole('option', { name: option, exact: true }).click();
}

test.describe('한국어 화면', () => {
	test('메인에서 CVE 번호로 찾아 패키지 화면으로 간다', async ({ page }) => {
		await page.goto('/ko');
		await expect(page.getByRole('link', { name: 'next', exact: true })).toBeVisible();

		await page.getByRole('searchbox').pressSequentially('CVE-2025-29927');
		await expect(page.getByRole('searchbox')).toHaveValue('CVE-2025-29927');
		await expect(page).toHaveURL(/q=CVE-2025-29927/);
		await expect(page.locator('tbody tr')).toHaveCount(1);

		await page.getByRole('link', { name: 'next', exact: true }).click();
		await expect(page).toHaveURL(/\/ko\/next\?q=CVE-2025-29927/);
		await expect(page.getByRole('heading', { level: 1, name: 'next' })).toBeVisible();
		await expect(versionRows(page).first()).toBeVisible();
	});

	test('필터가 주소에 남고, 그 주소로 바로 들어와도 같은 화면이다', async ({ page }) => {
		await page.goto('/ko/next');
		const all = await countRows(versionRows(page));

		await page.getByRole('group', { name: '알려진 취약점' }).getByRole('button', { name: /있음/ }).click();
		await expect(page).toHaveURL(/status=affected/);
		await choose(page, '메이저 버전', '14.x');
		await expect(page).toHaveURL(/major=14/);
		// 주소가 바뀐 뒤 표가 다시 그려질 때까지 기다렸다가 센다.
		await expect(versionRows(page)).not.toHaveCount(all);
		await expect(versionRows(page).first()).toContainText('14.');
		const filtered = await countRows(versionRows(page));
		expect(filtered).toBeGreaterThan(0);
		expect(filtered).toBeLessThan(all);

		await page.reload();
		await expect(versionRows(page)).toHaveCount(filtered);
		await expect(page.getByRole('combobox', { name: '메이저 버전' })).toContainText('14.x');
	});

	test('행을 누르면 목록이 열리고 상세를 오간 뒤 Esc로 닫힌다', async ({ page }) => {
		await page.goto('/ko/next?major=14');
		await page.getByRole('button', { name: /^14\.2\.35 취약점/ }).click();
		const dialog = page.getByRole('dialog');
		await expect(dialog).toContainText('next 14.2.35');
		await expect(page).toHaveURL(/at=14\.2\.35/);

		const first = dialog.locator('.row-action').first();
		const id = (await first.textContent())?.trim() ?? '';
		await first.click();
		await expect(dialog.getByRole('heading', { level: 2 })).toHaveText(id);
		await expect(dialog).toContainText('14.2.35 버전이 여기에 해당합니다');

		await dialog.getByRole('button', { name: /목록$/ }).click();
		await expect(dialog.locator('.row-action').first()).toBeFocused();

		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
		await expect(page).toHaveURL(/\/ko\/next\?major=14$/);
	});

	test('상세 주소를 공유하면 같은 상세가 열린다', async ({ page }) => {
		await page.goto('/ko/next?at=15.0.0&cve=CVE-2025-29927');
		const dialog = page.getByRole('dialog');
		await expect(dialog.getByRole('heading', { level: 2 })).toHaveText('CVE-2025-29927');
		await expect(dialog.getByRole('link', { name: 'NVD' })).toHaveAttribute(
			'href',
			'https://nvd.nist.gov/vuln/detail/CVE-2025-29927'
		);
	});

	test('프리릴리스는 켰을 때만 보인다', async ({ page }) => {
		await page.goto('/ko/next?q=canary');
		await expect(page.getByText('조건에 맞는 버전이 없습니다.')).toBeVisible();
		await page.getByRole('checkbox', { name: '프리릴리스' }).click();
		await expect(versionRows(page).first()).toContainText('canary');
	});

	test('역할과 언어 필터가 주소에 남고, 그 주소로 들어와도 같은 목록이다', async ({ page }) => {
		await page.goto('/ko');
		const all = await countRows(page.locator('tbody tr'));
		await choose(page, '역할', '백엔드');
		await expect(page).toHaveURL(/role=backend/);
		await choose(page, '언어', 'Python');
		await expect(page).toHaveURL(/role=backend&lang=python/);
		await expect(page.getByRole('link', { name: 'django', exact: true })).toBeVisible();
		await expect(page.getByRole('link', { name: 'requests', exact: true })).toBeHidden();
		await expect(page.getByRole('link', { name: 'express', exact: true })).toBeHidden();
		const filtered = await countRows(page.locator('tbody tr'));
		expect(filtered).toBeLessThan(all);

		await page.reload();
		await expect(page.locator('tbody tr')).toHaveCount(filtered);
		await expect(page.getByRole('combobox', { name: '언어', exact: true })).toContainText('Python');
	});

	test('취약점이 없는 버전만 볼 수 있다', async ({ page }) => {
		await page.goto('/ko/next?status=clean');
		await expect(versionRows(page).first()).toBeVisible();
		await expect(page.locator('tr.clickable')).toHaveCount(0);
	});

	test('관련 패키지의 취약점은 따로 열린다', async ({ page }) => {
		await page.goto('/ko/react');
		await page.getByRole('link', { name: '관련 패키지 보기' }).click();
		await page.getByRole('button', { name: /^react-server-dom-webpack 취약점/ }).click();
		const dialog = page.getByRole('dialog');
		await expect(dialog.getByRole('heading', { level: 2 })).toHaveText('react-server-dom-webpack');
		await expect(page).toHaveURL(/in=react-server-dom-webpack/);
		await dialog.locator('.row-action').first().click();
		await expect(dialog).toContainText('react-server-dom-webpack에서 영향받는 버전');
	});

	test('같은 번호로 배포되는 관련 패키지는 버전 행에서 따로 열린다', async ({ page }) => {
		await page.goto('/ko/react');
		await page.getByRole('button', { name: '19.2.4 관련 패키지 취약점 4건 보기' }).click();
		const dialog = page.getByRole('dialog');
		await expect(dialog.getByRole('heading', { level: 2 })).toHaveText('react 19.2.4 관련 패키지');
		await expect(page).toHaveURL(/at=19\.2\.4/);
		await expect(page).toHaveURL(/rel=1/);
		await expect(dialog.locator('.row-action')).toHaveCount(4);
		await page.keyboard.press('Escape');
		await expect(page).not.toHaveURL(/rel=1/);
	});

	test('본체와 같이 설치되는 패키지의 취약점은 본체 버전에 합쳐 센다', async ({ page }) => {
		await page.goto('/ko/nuxt?at=4.6.1');
		const dialog = page.getByRole('dialog');
		await expect(dialog.locator('.row-action')).toHaveCount(12);
		await expect(dialog.locator('.package').first()).toHaveText(/^@nuxt\//);
	});

	test('CVSS와 EPSS 머리의 정보 아이콘에 설명이 뜬다', async ({ page }) => {
		const hint = '30일 안에 공격에 쓰일 확률';
		await page.goto('/ko/react');
		await expect(versionRows(page).first()).toBeVisible();
		await expect(page.locator('thead .info')).toHaveCount(2);
		await page.getByRole('button', { name: hint }).hover();
		await expect(page.getByRole('tooltip', { name: hint })).toBeVisible();
		await expect(page.locator('footer')).not.toContainText('행을 누르면');
	});

	for (const path of ['/spring-webmvc', '/django', '/postgresql', '/echo']) {
		test(`${path} 화면이 열리고 행에서 목록이 열린다`, async ({ page }) => {
			await page.goto(`/ko${path}`);
			await page.locator('tr.clickable .row-action').first().click();
			await expect(page.getByRole('dialog').locator('.row-action').first()).toBeVisible();
		});
	}
});

test.describe('번역', () => {
	test('한국어 화면은 제목과 요약을 번역문으로 보여주고 원문으로 바꿔 볼 수 있다', async ({ page }) => {
		await page.goto('/ko/lodash?cve=CVE-2018-16487');
		const dialog = page.getByRole('dialog');
		const title = dialog.getByRole('heading', { level: 3 });
		await expect(title).toHaveText(/[가-힣]/);
		await expect(title).not.toHaveAttribute('lang');
		await expect(dialog.getByText('기계 번역')).toBeVisible();

		await dialog.getByRole('button', { name: '원문 보기' }).click();
		await expect(title).toHaveText('Prototype Pollution in lodash');
		await expect(title).toHaveAttribute('lang', 'en');
		await dialog.getByRole('button', { name: '번역 보기' }).click();
		await expect(title).toHaveText(/[가-힣]/);
	});

	test('일본어 화면도 번역문을 보여주고 원문으로 바꿔 볼 수 있다', async ({ page }) => {
		await page.goto('/ja/lodash?cve=CVE-2018-16487');
		const dialog = page.getByRole('dialog');
		const title = dialog.getByRole('heading', { level: 3 });
		await expect(title).toHaveText(/[ぁ-んァ-ヶ]/);
		await dialog.getByRole('button', { name: '原文を表示' }).click();
		await expect(title).toHaveText('Prototype Pollution in lodash');
	});

	test('번역이 없는 언어의 화면은 원문을 보여준다', async ({ page }) => {
		await page.goto('/en/lodash?cve=CVE-2018-16487');
		const dialog = page.getByRole('dialog');
		await expect(dialog.getByRole('heading', { level: 3 })).toHaveText('Prototype Pollution in lodash');
		await expect(dialog.getByRole('button', { name: 'Show original' })).toHaveCount(0);
	});
});

test.describe('없는 주소', () => {
	test('언어 주소 안에서는 그 언어로 안내하고 목록으로 돌아갈 수 있다', async ({ browser }) => {
		// 브라우저 언어가 달라도 주소의 언어를 따른다.
		const context = await browser.newContext({ locale: 'ja-JP' });
		const page = await context.newPage();
		await page.goto('/ko/no-such-package');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('페이지를 찾을 수 없습니다');
		await expect(page.getByRole('img', { name: '404' })).toBeVisible();
		await page.getByRole('link', { name: '기술 스택 목록으로' }).click();
		await expect(page).toHaveURL(/\/ko$/);
		await context.close();
	});

	test('언어 주소 밖에서는 브라우저 언어로 안내한다', async ({ browser }) => {
		const context = await browser.newContext({ locale: 'ja-JP' });
		const page = await context.newPage();
		await page.goto('/no/such/page');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('ページが見つかりません');
		await context.close();
	});
});

test.describe('언어', () => {
	for (const [locale, lang, heading] of [
		['ko-KR', 'ko', '버전별 취약점'],
		['ja-JP', 'ja', 'バージョン別の脆弱性'],
		['en-GB', 'en', 'Vulnerabilities by version'],
		['fr-FR', 'en', 'Vulnerabilities by version']
	]) {
		test.describe(`브라우저 언어가 ${locale}`, () => {
			test.use({ locale });

			test(`/ 로 오면 /${lang} 로 간다`, async ({ page }) => {
				await page.goto('/');
				await expect(page).toHaveURL(new RegExp(`/${lang}$`));
				await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
				await expect(page.locator('html')).toHaveAttribute('lang', lang);
			});
		});
	}

	test.describe('브라우저 언어가 한국어여도', () => {
		test.use({ locale: 'ko-KR' });

		test('언어가 든 주소는 그 언어로 보여준다', async ({ page }) => {
			await page.goto('/ja/next');
			await expect(page.getByRole('combobox', { name: 'メジャーバージョン' })).toBeVisible();
			await expect(page).toHaveURL(/\/ja\/next$/);
		});

		test('언어를 바꾸면 보던 화면과 필터가 유지되고 다음 방문에도 그 언어다', async ({ page }) => {
			await page.goto('/ko/next?major=14&status=affected');
			const rows = await countRows(versionRows(page));

			await choose(page, '화면 언어', 'English');
			await expect(page).toHaveURL(/\/en\/next\?major=14&status=affected$/);
			await expect(page.getByRole('group', { name: 'Known vulnerabilities' })).toBeVisible();
			await expect(page.locator('html')).toHaveAttribute('lang', 'en');
			await expect(versionRows(page)).toHaveCount(rows);

			await page.goto('/');
			await expect(page).toHaveURL(/\/en$/);
		});
	});

	test('영어 화면의 숫자와 범위 문장이 영어로 나온다', async ({ page }) => {
		await page.goto('/en/next?at=15.0.0&cve=CVE-2025-29927');
		const dialog = page.getByRole('dialog');
		await expect(dialog).toContainText('Affected versions of next');
		await expect(dialog).toContainText(/\d+\.\d+\.\d+ or later, before \d+\.\d+\.\d+/);
		await expect(dialog).toContainText('15.0.0 falls in this range');
		await expect(dialog).toContainText('Patched in');
	});
});

test.describe('공유와 검색엔진', () => {
	test('공유 버튼은 지금 주소를 복사한다', async ({ page, context }) => {
		await context.grantPermissions(['clipboard-read', 'clipboard-write']);
		await page.goto('/ko/next?status=affected');
		await expect(versionRows(page).first()).toBeVisible();
		await page.getByRole('main').getByRole('button', { name: '공유' }).first().click();
		await expect(page.getByRole('status').first()).toHaveText('링크를 복사했습니다.');
		expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
			/\/ko\/next\?status=affected$/
		);
	});

	test('패키지 화면에 미리보기와 검색엔진 정보가 있다', async ({ page }) => {
		await page.goto('/ja/next');
		const meta = (name: string) => page.locator(`meta[property="${name}"], meta[name="${name}"]`);
		await expect(page).toHaveTitle('next バージョン別の脆弱性 · SETO');
		await expect(meta('og:title')).toHaveAttribute('content', 'next バージョン別の脆弱性 · SETO');
		await expect(meta('og:image')).toHaveAttribute('content', /\/og\.png$/);
		await expect(meta('og:url')).toHaveAttribute('content', /\/ja\/next$/);
		await expect(meta('twitter:card')).toHaveAttribute('content', 'summary_large_image');
		await expect(page.locator('link[rel="alternate"][hreflang="ko"]')).toHaveAttribute(
			'href',
			/\/ko\/next$/
		);
		const response = await page.request.get('/og.png');
		expect(response.headers()['content-type']).toBe('image/png');
	});

	test('사이트맵에 모든 언어의 패키지 주소가 있다', async ({ page }) => {
		const sitemap = await (await page.request.get('/sitemap.xml')).text();
		for (const path of ['/ko/next', '/en/django', '/ja/postgresql']) {
			expect(sitemap).toContain(`${path}</loc>`);
		}
		expect(await (await page.request.get('/robots.txt')).text()).toContain('Sitemap: ');
	});
});

test.describe('상세 정보', () => {
	test('실제 공격에 쓰인 취약점은 경고와 공격 조건, 약점 유형을 보여준다', async ({ page }) => {
		await page.goto('/ko/next?at=15.0.0&cve=CVE-2025-29927');
		const dialog = page.getByRole('dialog');
		await expect(dialog.getByRole('note')).toContainText('실제 공격에 쓰인 취약점');
		await expect(dialog).toContainText('네트워크로 원격 공격');
		await expect(dialog.getByRole('link', { name: 'CWE-285' })).toHaveAttribute(
			'href',
			'https://cwe.mitre.org/data/definitions/285.html'
		);
		await expect(dialog).toContainText('참고 자료');
	});

	test('메인에서 번호로 찾으면 번호 목록을 받아 와 찾는다', async ({ page }) => {
		await page.goto('/ko?q=CVE-2025-29927');
		await expect(page.getByRole('link', { name: 'next', exact: true })).toBeVisible();
		await expect(page.locator('tbody tr')).toHaveCount(1);
	});
});

