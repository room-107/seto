import { expect, test, type Page } from '@playwright/test';

const LIGHT = 'rgb(250, 250, 250)';
const DARK = 'rgb(15, 17, 21)';

/** 본문 바탕과 브라우저 창의 색(theme-color)이 모두 그 색인지 본다. */
async function expectBackground(page: Page, color: string) {
	await expect(page.locator('body')).toHaveCSS('background-color', color);
	const themeColor = await page.evaluate(() => {
		const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
		const probe = document.createElement('i');
		probe.style.color = metas.find((meta) => matchMedia(meta.media).matches)?.content ?? '';
		document.body.append(probe);
		const applied = getComputedStyle(probe).color;
		probe.remove();
		return applied;
	});
	expect(themeColor).toBe(color);
}

async function chooseTheme(page: Page, label: string, option: string) {
	await page.getByRole('combobox', { name: label, exact: true }).click();
	await page.getByRole('option', { name: option, exact: true }).click();
}

test.describe('테마', () => {
	test('고르지 않으면 기기 설정을 따르고, 보는 중에 바뀌어도 따라간다', async ({ page }) => {
		await page.emulateMedia({ colorScheme: 'dark' });
		await page.goto('/ko');
		await expectBackground(page, DARK);
		await page.emulateMedia({ colorScheme: 'light' });
		await expectBackground(page, LIGHT);
	});

	for (const [system, option, chosen] of [
		['light', '다크', DARK],
		['dark', '라이트', LIGHT]
	] as const) {
		test(`기기가 ${system}이어도 ${option}를 고르면 다시 와도 그 테마다`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: system });
			await page.goto('/ko');
			await chooseTheme(page, '화면 테마', option);
			await expectBackground(page, chosen);

			await page.goto('/ko/nodejs');
			await expectBackground(page, chosen);
			await page.getByRole('combobox', { name: '화면 테마' }).click();
			await expect(page.getByRole('option', { name: option })).toHaveAttribute(
				'aria-selected',
				'true'
			);
		});
	}

	test('시스템 설정으로 되돌리면 다시 기기 설정을 따른다', async ({ page }) => {
		await page.emulateMedia({ colorScheme: 'light' });
		await page.goto('/ko');
		await chooseTheme(page, '화면 테마', '다크');
		await expectBackground(page, DARK);
		await chooseTheme(page, '화면 테마', '시스템 설정');
		await expectBackground(page, LIGHT);
		await page.reload();
		await expectBackground(page, LIGHT);
	});

	test('키보드로 고를 수 있다', async ({ page }) => {
		await page.emulateMedia({ colorScheme: 'light' });
		await page.goto('/en');
		const trigger = page.getByRole('combobox', { name: 'Color theme' });
		await trigger.focus();
		await page.keyboard.press('Enter');
		await expect(page.getByRole('listbox', { name: 'Color theme' })).toBeVisible();
		await page.keyboard.press('End');
		await page.keyboard.press('Enter');
		await expectBackground(page, DARK);
		await expect(trigger).toBeFocused();
	});

	test('앱 스크립트가 돌기 전에 이미 저장한 테마라 번쩍이지 않는다', async ({ page }) => {
		await page.emulateMedia({ colorScheme: 'light' });
		await page.goto('/ko');
		await chooseTheme(page, '화면 테마', '다크');

		await page.route('**/*.js', (route) => route.abort());
		for (const path of ['/ko', '/ko/nodejs', '/']) {
			await page.goto(path);
			await expectBackground(page, DARK);
		}
	});

	test('저장소를 못 써도 오류 없이 고른 테마로 보이고, 언어를 바꿔도 남는다', async ({ page }) => {
		const errors: Error[] = [];
		page.on('pageerror', (error) => errors.push(error));
		await page.addInitScript(() => {
			Object.defineProperty(window, 'localStorage', {
				get() {
					throw new DOMException('denied', 'SecurityError');
				}
			});
		});
		await page.emulateMedia({ colorScheme: 'light' });
		await page.goto('/ko');
		await expectBackground(page, LIGHT);
		await chooseTheme(page, '화면 테마', '다크');
		await expectBackground(page, DARK);

		await chooseTheme(page, '화면 언어', '日本語');
		await expect(page).toHaveURL(/\/ja$/);
		await expectBackground(page, DARK);
		await page.getByRole('combobox', { name: '表示テーマ' }).click();
		await expect(page.getByRole('option', { name: 'ダーク' })).toHaveAttribute(
			'aria-selected',
			'true'
		);
		expect(errors).toEqual([]);
	});

	test('종이에는 다크를 골라도 밝은 바탕의 색으로 찍는다', async ({ page }) => {
		await page.goto('/ko');
		await chooseTheme(page, '화면 테마', '다크');
		await expect(page.locator('body')).toHaveCSS('background-color', DARK);
		await page.emulateMedia({ media: 'print' });
		await expect(page.locator('body')).toHaveCSS('background-color', LIGHT);
	});
});
