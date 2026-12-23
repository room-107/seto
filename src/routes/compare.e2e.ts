import { expect, test, type Page } from '@playwright/test';
import type { PackageData, VersionEntry } from '#lib/data/types.ts';

// 건수와 권장 버전은 수집할 때마다 달라진다. 지금 데이터에서 버전을 찾아 쓴다.
async function load(page: Page, path: string): Promise<PackageData> {
	return (await page.request.get(`/data/${path}.json`)).json();
}

function find(data: PackageData, matches: (entry: VersionEntry) => boolean): VersionEntry {
	const entry = data.versions.find(matches);
	if (!entry) throw new Error(`${data.slug}: 조건에 맞는 버전이 없다`);
	return entry;
}

const stable = (entry: VersionEntry) => !entry.prerelease && !entry.eol;

const compareUrl = (slug: string, from: string, to: string) =>
	`/ko/${slug}?view=compare&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;

/** 건수 표의 한 줄에서 전체 칸. 첫 표가 기본 구성이다. */
const total = (page: Page, group: string) =>
	page.locator(`tr[data-group="${group}"]`).first().locator('td').nth(1);

const picker = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true });

test.describe('버전 비교', () => {
	for (const path of ['db/postgresql', 'npm/next', 'maven/spring-boot', 'db/nodejs']) {
		test(`${path}: 해결, 남음, 새로 걸림을 더하면 버전 표의 건수와 같다`, async ({ page }) => {
			const data = await load(page, path);
			const affected = data.versions.filter((entry) => stable(entry) && entry.vulns.length);
			const [target, current] = [affected[0], affected[affected.length - 1]];

			await page.goto(`/ko/${data.slug}?q=${current.version}`);
			const label = (entry: VersionEntry) =>
				new RegExp(`^${entry.version.replaceAll('.', '\\.')} 취약점 ${entry.vulns.length}건`);
			await expect(page.getByRole('button', { name: label(current) })).toBeVisible();

			await page.goto(compareUrl(data.slug, current.version, target.version));
			await expect(total(page, 'fixed')).toBeVisible();
			const read = async (group: string) => Number(await total(page, group).textContent());
			const remaining = await read('remaining');
			expect((await read('fixed')) + remaining).toBe(current.vulns.length);
			expect((await read('added')) + remaining).toBe(target.vulns.length);
		});
	}

	test('표의 버전에서 열면 권장 버전과 비교하고, 그 주소로 들어와도 같은 화면이다', async ({ page }) => {
		const data = await load(page, 'db/postgresql');
		const current = find(data, (entry) => stable(entry) && !!entry.safe);
		await page.goto(`/ko/postgresql?at=${current.version}`);
		await page.getByRole('dialog').getByRole('link', { name: '버전 비교' }).click();

		await expect(page).toHaveURL(new RegExp(`view=compare&from=${current.version}&to=${current.safe}$`));
		const headline = page.getByText(`알려진 취약점 ${current.vulns.length}건이 해결됩니다`);
		await expect(headline).toBeVisible();
		await expect(page.locator('.totals')).toContainText(`${current.safe} 알려진 취약점 없음`);
		await expect(page).toHaveTitle(`PostgreSQL ${current.version} → ${current.safe} 비교 · SETO`);
		await expect(page.locator('[data-list="fixed"] .row-action')).toHaveCount(current.vulns.length);

		await page.reload();
		await expect(headline).toBeVisible();

		await page.goBack();
		await expect(page.getByRole('dialog')).toContainText(`PostgreSQL ${current.version}`);
	});

	test('취약점을 누르면 상세가 열리고, 닫으면 비교로 돌아온다', async ({ page }) => {
		const data = await load(page, 'db/postgresql');
		const current = find(data, (entry) => stable(entry) && !!entry.safe);
		await page.goto(compareUrl('postgresql', current.version, current.safe ?? ''));
		const first = page.locator('[data-list="fixed"] .row-action').first();
		const id = (await first.textContent())?.trim() ?? '';
		await first.click();
		const dialog = page.getByRole('dialog');
		await expect(dialog.getByRole('heading', { level: 2 })).toHaveText(id);
		await expect(dialog).toContainText(`${current.version} 버전이 여기에 해당합니다`);
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
		await expect(page).toHaveURL(/view=compare&from=[\d.]+&to=[\d.]+$/);
		await expect(first).toBeFocused();
	});

	test('버전을 쳐서 고르면 주소가 바뀌고, 목록으로 돌아가면 비교 값이 빠진다', async ({ page }) => {
		const data = await load(page, 'npm/next');
		const current = find(data, (entry) => stable(entry) && !!entry.saferLine);
		await page.goto('/ko/next?major=14');
		await page.getByRole('link', { name: '버전 비교' }).click();
		await expect(page.getByText('두 버전을 고르면')).toBeVisible();

		await picker(page, '지금 버전').fill(current.version);
		await page.keyboard.press('Enter');
		await expect(picker(page, '옮길 버전')).toHaveValue(current.saferLine ?? '');
		await expect(total(page, 'fixed')).toHaveText(String(current.vulns.length));

		await page.getByRole('link', { name: '버전 목록' }).click();
		await expect(page).toHaveURL(/\/ko\/next\?major=14$/);
	});

	test('지원이 끝난 버전으로 옮기면 해결됐다거나 취약점이 없다고 적지 않는다', async ({ page }) => {
		const data = await load(page, 'db/postgresql');
		const target = find(data, (entry) => !!entry.eol);
		const current = find(data, (entry) => stable(entry) && !!entry.vulns.length);
		await page.goto(compareUrl('postgresql', current.version, target.version));
		await expect(page.getByText('옮길 버전은 지원이 끝나 해결되는지 알 수 없습니다')).toBeVisible();
		await expect(page.locator('tr[data-group="fixed"]')).toContainText('옮길 버전에는 기록 없음');
		await expect(page.locator('.totals')).not.toContainText('알려진 취약점 없음');
		await expect(page.getByText(/지원이 끝났습니다\. 그 뒤에 공개된 취약점은/)).toBeVisible();
	});

	test('선택 모듈은 기본 구성과 따로 세고 그 상세를 연다', async ({ page }) => {
		const data = await load(page, 'maven/spring-framework');
		const mvc = 'org.springframework:spring-webmvc';
		const current = find(
			data,
			(entry) => stable(entry) && !!entry.vulns.length && !!entry.related?.[mvc]?.length
		);
		const target = current.safe ?? current.saferLine ?? '';
		await page.goto(compareUrl('spring-framework', current.version, target));
		await expect(total(page, 'fixed')).toHaveText(String(current.vulns.length));
		await expect(page.locator('.headline')).toContainText('기본 구성:');
		await expect(page.locator('.totals')).toHaveText([/^기본 구성:/, /^선택 모듈:/]);
		const optional = page.locator('section.panel', {
			has: page.getByRole('heading', { name: '선택 모듈' })
		});
		const row = optional.locator('[data-list] tr', { hasText: mvc }).first();
		const affected = page.getByRole('heading', { level: 4, name: /에서 영향받는 버전$/ });
		await row.locator('.row-action').click();
		await expect(page).toHaveURL(/rel=1/);
		await expect(affected).toContainText(mvc);
		await page.reload();
		await expect(affected).toContainText(mvc);
	});

	test('없는 버전, 같은 버전, 낮은 버전, 프리릴리스를 그대로 알린다', async ({ page }) => {
		const data = await load(page, 'npm/next');
		const [newest] = data.versions.filter(stable);
		const older = find(data, (entry) => stable(entry) && entry.line !== newest.line);
		const canary = find(data, (entry) => !!entry.prerelease);

		await page.goto(compareUrl('next', newest.version, '999.0.0'));
		await expect(picker(page, '옮길 버전')).toHaveValue('999.0.0');
		await expect(picker(page, '옮길 버전')).toHaveAccessibleDescription('목록에 없는 버전입니다.');
		await expect(page.locator('.verdict')).toHaveCount(0);

		await page.goto(compareUrl('next', newest.version, newest.version));
		await expect(page.getByText('두 버전이 같습니다.')).toBeVisible();

		await page.goto(compareUrl('next', newest.version, older.version));
		await expect(page.getByText('옮길 버전이 지금 버전보다 낮습니다.')).toBeVisible();
		await page.getByRole('button', { name: '두 버전 바꾸기' }).click();
		await expect(picker(page, '지금 버전')).toHaveValue(older.version);
		await expect(page.getByText('옮길 버전이 지금 버전보다 낮습니다.')).toBeHidden();

		await page.goto(compareUrl('next', older.version, canary.version));
		await expect(page.getByText('정식 버전이 아닌 프리릴리스입니다.')).toBeVisible();
	});

	test('버전이 하나뿐인 패키지에는 비교를 두지 않는다', async ({ page }) => {
		const data = await load(page, 'npm/next');
		const single = { ...data, versions: data.versions.filter(stable).slice(0, 1) };
		await page.route('**/data/npm/next.json', (route) => route.fulfill({ json: single }));
		await page.goto('/ko/next');
		await expect(page.getByRole('combobox', { name: '메이저 버전' })).toBeVisible();
		await expect(page.locator('.table-scroll.panel tbody')).toBeVisible();
		await expect(page.getByRole('link', { name: '버전 비교' })).toHaveCount(0);
		await page.goto('/ko/next?view=compare');
		await expect(page.getByText('버전이 하나뿐이라 비교할 수 없습니다.')).toBeVisible();
	});

	test('영어와 일본어 화면도 그 언어로 결론을 적는다', async ({ page }) => {
		const data = await load(page, 'db/postgresql');
		const current = find(data, (entry) => stable(entry) && !!entry.safe);
		const query = `view=compare&from=${current.version}&to=${current.safe}`;
		await page.goto(`/en/postgresql?${query}`);
		await expect(page.locator('.headline')).toHaveText(/Fixes \d+ known vulnerabilities$/);
		await page.goto(`/ja/postgresql?${query}`);
		await expect(page.locator('.headline')).toHaveText(/既知の脆弱性\d+件が解消されます$/);
	});
});
