import { expect, test, type Locator, type Page } from '@playwright/test';
import type { PackageData } from '#lib/data/types.ts';
import { splitBom } from '#lib/stack/bom-report.ts';
import { bomLine, readBom, type BomFile } from '#lib/stack/bom.ts';
import type { StackCatalog } from '#lib/stack/catalog.ts';
import type { Library } from '#lib/stack/libraries.ts';
import { serveOsv } from './osv-server.ts';

// 건수와 의존성 버전은 수집할 때마다 달라질 수 있다. 지금 데이터에서 읽어 비교한다.
async function load<T>(page: Page, path: string): Promise<T> {
	return (await page.request.get(path)).json();
}

const loadPackage = (page: Page, path: string) => load<PackageData>(page, `/data/${path}.json`);

/** 그 버전의 BOM을 판정하는 곳에 따라 나눈 것. */
async function loadBom(page: Page, version: string) {
	const file = await load<BomFile>(page, `/data/boms/spring-boot/${bomLine(version)}.json`);
	const contents = readBom(file, version);
	if (!contents) throw new Error(`${version}의 BOM이 없다`);
	return splitBom(contents, await load<StackCatalog>(page, '/stack.json'));
}

/** OSV에서 확인할 것 가운데 그룹에 혼자 있는 것. 묶지 않은 이름으로 줄이 나온다. */
function loneLibrary(libraries: Library[]): Library {
	const groupOf = ({ name }: Library) => name.split(':')[0];
	const found = libraries.find(
		(each) => libraries.filter((other) => groupOf(other) === groupOf(each)).length === 1
	);
	if (!found) throw new Error('그룹에 혼자 있는 의존성이 없다');
	return found;
}

const urlOf = (bom: string, more = '') => `/ko/spring-boot?view=dependencies&bom=${bom}${more}`;

const rowOf = (page: Page, name: string): Locator =>
	page.getByRole('row', { name: new RegExp(`^${name.replaceAll('.', '\\.')} `) });

const picker = (page: Page) => page.getByRole('combobox', { name: 'Spring Boot 버전' });

const pill = (page: Page, name: string) =>
	page.getByRole('group', { name: '알려진 취약점' }).getByRole('button', { name: new RegExp(`^${name}`) });

/** 알약에 적힌 건수. */
const countOf = async (page: Page, name: string) =>
	Number(await pill(page, name).locator('.count').textContent());

const OLD = '3.4.0';
const NEW = '3.5.0';

const advisory = ({ name }: Library, fixed: string) => ({
	id: 'GHSA-aaaa-bbbb-cccc',
	aliases: ['CVE-2030-0001'],
	summary: 'Files can be read',
	details: 'An attacker can read files.',
	published: '2026-03-04T00:00:00Z',
	database_specific: { severity: 'HIGH' },
	affected: [
		{
			package: { name, ecosystem: 'Maven' },
			ranges: [{ type: 'ECOSYSTEM', events: [{ introduced: '0' }, { fixed }] }]
		}
	]
});

test.describe('버전이 정하는 의존성', () => {
	test('BOM이 있는 제품의 제목 줄에서만 열고, 버전 표로 돌아간다', async ({ page }) => {
		await serveOsv(page, { published: 'all' });
		await page.goto('/ko/next');
		await expect(page.getByRole('link', { name: '버전 비교' })).toBeVisible();
		await expect(page.getByRole('link', { name: '의존성' })).toHaveCount(0);

		await page.goto('/ko/next?view=dependencies');
		await expect(page.getByRole('table')).toBeVisible();
		await expect(page.getByRole('heading', { name: /^의존성 버전/ })).toHaveCount(0);

		await page.goto('/ko/spring-boot');
		await page.getByRole('link', { name: '의존성', exact: true }).click();
		await expect(page).toHaveURL(/view=dependencies&bom=[\d.]+$/);
		await expect(page.getByRole('heading', { name: /^의존성 버전/ })).toBeVisible();

		await page.getByRole('link', { name: '버전 목록' }).click();
		await expect(page).toHaveURL(/\/ko\/spring-boot$/);
		await expect(page.getByRole('heading', { name: /^버전/ })).toBeVisible();
	});

	test('버전을 고르면 그 버전이 정한 제품 버전과 제품 화면의 건수로 바뀐다', async ({ page }) => {
		await serveOsv(page, { published: 'all' });
		const tomcat = await loadPackage(page, 'db/tomcat');
		const expectTomcat = async (boot: string) => {
			const { products } = await loadBom(page, boot);
			const managed = products.find(({ slug }) => slug === 'tomcat')?.written;
			const entry = tomcat.versions.find(({ version }) => version === managed);
			if (!entry) throw new Error('Tomcat 버전이 없다');
			const row = rowOf(page, 'Apache Tomcat');
			await expect(row).toContainText(entry.version);
			await expect(row.locator('td').nth(4)).toHaveText(String(entry.vulns.length));
		};

		await page.goto(urlOf(OLD));
		await expectTomcat(OLD);
		await picker(page).fill(NEW);
		await page.getByRole('option', { name: NEW, exact: true }).click();
		await expect(page).toHaveURL(new RegExp(`bom=${NEW.replaceAll('.', '\\.')}$`));
		await expect(page).toHaveTitle(`Spring Boot ${NEW} 의존성 · SETO`);
		await expectTomcat(NEW);

		await page.reload();
		await expect(picker(page)).toHaveValue(NEW);
		await expectTomcat(NEW);
	});

	test('등록되지 않은 의존성은 OSV의 답으로 채우고, 연 취약점이 주소에 남는다', async ({ page }) => {
		const { libraries } = await loadBom(page, NEW);
		const target = loneLibrary(libraries);
		await serveOsv(page, {
			published: 'all',
			ids: { [`${target.name}@${target.version}`]: [['GHSA-aaaa-bbbb-cccc']] },
			records: [advisory(target, '9999.0.0')]
		});
		await page.goto(urlOf(NEW, '&status=affected'));
		const row = rowOf(page, target.name);
		await expect(row).toContainText('OSV에서 확인');
		await expect(row).toContainText('High');

		await row.getByRole('button').first().click();
		const dialog = page.getByRole('dialog');
		await dialog.getByRole('button', { name: /CVE-2030-0001/ }).click();
		await expect(page).toHaveURL(/cve=CVE-2030-0001/);

		await page.reload();
		await expect(dialog).toContainText('An attacker can read files.');
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
		await expect(page).toHaveURL(new RegExp(`${NEW.replaceAll('.', '\\.')}&status=affected$`));
	});

	test('취약점 있음과 없음을 더하면 전체와 같고, 있는 것이 먼저 나온다', async ({ page }) => {
		await serveOsv(page, { published: 'all' });
		await page.goto(urlOf(NEW));
		await expect(page.getByText('Maven Central · OSV에서 확인').first()).toBeAttached();
		const [all, affected, clean] = [
			await countOf(page, '전체'),
			await countOf(page, '있음'),
			await countOf(page, '없음')
		];
		expect(affected).toBeGreaterThan(0);
		expect(affected + clean).toBe(all);
		const names = page.locator('tbody tr td:first-child');
		const every = await names.allTextContents();
		expect(every).toHaveLength(all);

		await pill(page, '있음').click();
		await expect(page).toHaveURL(/status=affected/);
		await expect(names).toHaveText(every.slice(0, affected));
	});

	test('OSV가 답하지 않으면 취약점이 없다고 적지 않고, 다시 확인할 수 있다', async ({ page }) => {
		const { libraries } = await loadBom(page, NEW);
		const target = loneLibrary(libraries);
		const osv = await serveOsv(page, { published: 'all' });
		osv.down = true;
		await page.goto(urlOf(NEW));
		await expect(rowOf(page, 'Apache Tomcat')).toBeVisible();
		await page.getByRole('button', { name: `확인 못 함 ${libraries.length}개` }).click();
		await expect(page.getByRole('dialog').getByText(target.name, { exact: true })).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(rowOf(page, target.name)).toHaveCount(0);

		osv.down = false;
		await page.getByRole('button', { name: '다시 시도' }).click();
		await expect(rowOf(page, target.name)).toContainText('알려진 취약점 없음');
		await expect(page.getByRole('button', { name: /확인 못 함/ })).toHaveCount(0);
	});

	test('없는 버전과 받지 못한 자료를 그대로 알린다', async ({ page }) => {
		await serveOsv(page, { published: 'all' });
		await page.goto(urlOf('9.9.9'));
		await expect(picker(page)).toHaveValue('9.9.9');
		await expect(page.getByText('목록에 없는 버전입니다.')).toBeVisible();
		await expect(page.getByRole('table')).toHaveCount(0);

		await page.route('**/data/boms/**', (route) => route.abort());
		await page.goto(urlOf(NEW));
		await expect(page.getByText('의존성을 불러오지 못했습니다.')).toBeVisible();
		await page.unroute('**/data/boms/**');
		await page.getByRole('button', { name: '다시 시도' }).click();
		await expect(rowOf(page, 'Apache Tomcat')).toBeVisible();
	});

	test('영어와 일본어 화면도 그 언어로 적는다', async ({ page }) => {
		await serveOsv(page, { published: 'all' });
		for (const [lang, title, heading] of [
			['en', `Spring Boot ${NEW} dependencies · SETO`, /^Dependency versions/],
			['ja', `Spring Boot ${NEW} の依存関係 · SETO`, /^依存関係のバージョン/]
		] as const) {
			await page.goto(`/${lang}/spring-boot?view=dependencies&bom=${NEW}`);
			await expect(page).toHaveTitle(title);
			await expect(page.getByRole('heading', { name: heading })).toBeVisible();
			await expect(page.getByRole('row').filter({ hasText: 'Apache Tomcat' })).toBeVisible();
			await expect(page.getByRole('main')).not.toContainText(/[가-힣]/);
		}
	});
});
