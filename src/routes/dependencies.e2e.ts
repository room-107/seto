import { expect, test, type Locator, type Page } from '@playwright/test';
import type { PackageData } from '#lib/data/types.ts';
import { splitBom } from '#lib/stack/bom-report.ts';
import {
	readBomChecks,
	type BomChecksFile,
	type BomDetails,
	type BomVulnerabilities
} from '#lib/stack/bom-checks.ts';
import { bomLine, readBom, type BomFile } from '#lib/stack/bom.ts';
import type { StackCatalog } from '#lib/stack/catalog.ts';
import { libraryKey, type Library, type LibraryChecks } from '#lib/stack/libraries.ts';
import { countChanges } from './row-counts.ts';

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

const checksPath = (version: string) => `/data/boms/spring-boot/checks/${bomLine(version)}.json`;

/** 그 버전의 의존성을 수집할 때 확인한 결과. */
async function loadChecks(page: Page, version: string): Promise<LibraryChecks> {
	return readBomChecks(
		await load<BomChecksFile>(page, checksPath(version)),
		await load<BomVulnerabilities>(page, '/data/boms/spring-boot/checks/vulnerabilities.json')
	);
}

const groupOf = (name: string) => name.split(':')[0];

/** OSV에서 확인한 것 가운데 그룹에 혼자 있는 것. 묶지 않은 이름으로 줄이 나온다. */
function loneLibrary(
	libraries: Library[],
	checks: LibraryChecks,
	status: 'affected' | 'clean'
): Library {
	const found = libraries.find(
		(each) =>
			checks.get(libraryKey(each))?.status === status &&
			libraries.filter(({ name }) => groupOf(name) === groupOf(each.name)).length === 1
	);
	if (!found) throw new Error(`그룹에 혼자 있는 ${status} 의존성이 없다`);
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

// 이 화면은 수집해 둔 결과만 쓴다. 밖으로 나가는 요청이 있으면 실패한다.
let outside: string[] = [];
test.beforeEach(async ({ page, baseURL }) => {
	outside = [];
	await page.route(
		(url) => url.origin !== new URL(baseURL ?? '').origin && url.protocol.startsWith('http'),
		(route) => {
			outside.push(route.request().url());
			return route.abort();
		}
	);
});
test.afterEach(() => expect(outside).toEqual([]));

test.describe('버전이 정하는 의존성', () => {
	test('BOM이 있는 제품의 제목 줄에서만 열고, 버전 표로 돌아간다', async ({ page }) => {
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

	test('등록된 제품과 OSV에서 확인한 의존성이 한 번에 나온다', async ({ page }) => {
		const counts = await countChanges(page);
		await page.goto(urlOf(NEW));
		await expect(page.getByText('Maven Central · OSV에서 확인').first()).toBeAttached();
		await page.waitForLoadState('networkidle');
		expect(await counts()).toEqual([0, await countOf(page, '전체')]);
	});

	test('OSV에서 확인한 취약점을 열면 상세 글을 받아 보여주고, 주소에 남는다', async ({ page }) => {
		const checks = await loadChecks(page, NEW);
		const { name, version } = loneLibrary((await loadBom(page, NEW)).libraries, checks, 'affected');
		const check = checks.get(libraryKey({ source: 'maven', name, version }));
		if (check?.status !== 'affected') throw new Error('취약점이 없다');
		const [{ id }] = check.vulnerabilities;
		const detailsPath = `/data/boms/spring-boot/checks/details/${groupOf(name)}.json`;
		const { summary } = (await load<BomDetails>(page, detailsPath))[name][id];
		if (!summary) throw new Error(`${id}의 요약이 없다`);

		await page.goto(urlOf(NEW, '&status=affected'));
		const row = rowOf(page, name);
		await expect(row).toContainText('OSV에서 확인');
		await expect(row.locator('td').nth(4)).toHaveText(String(check.vulnerabilities.length));

		await page.route(`**${detailsPath}`, (route) => route.abort());
		await row.getByRole('button').first().click();
		const dialog = page.getByRole('dialog');
		await dialog.getByRole('button', { name: new RegExp(id) }).click();
		await expect(dialog.getByText('취약점을 불러오지 못했습니다.')).toBeVisible();
		await page.unroute(`**${detailsPath}`);
		await dialog.getByRole('button', { name: '다시 시도' }).click();
		// 요약에는 여러 줄과 여러 칸의 공백이 있을 수 있다.
		const text = summary.replace(/\s+/g, ' ').slice(0, 60);
		await expect(dialog).toContainText(text);
		await expect(page).toHaveURL(new RegExp(`cve=${id}`));

		await page.reload();
		await expect(dialog).toContainText(text);
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
		await expect(page).toHaveURL(new RegExp(`${NEW.replaceAll('.', '\\.')}&status=affected$`));
	});

	test('취약점 있음과 없음을 더하면 전체와 같고, 있는 것이 먼저 나온다', async ({ page }) => {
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

	test('수집할 때 답을 받지 못한 것은 취약점이 없다고 적지 않고 확인 못 함에 넣는다', async ({
		page
	}) => {
		const checks = await loadChecks(page, NEW);
		const { libraries } = await loadBom(page, NEW);
		const target = loneLibrary(libraries, checks, 'clean');
		const unlisted = libraries.filter(
			(library) => checks.get(libraryKey(library))?.status === 'unlisted'
		).length;
		const [group, artifact] = target.name.split(':');
		const file = await load<BomChecksFile>(page, checksPath(NEW));
		delete file.clean[group];
		file.failed[group] = [[[artifact], [target.version]]];
		await page.route(`**${checksPath(NEW)}`, (route) => route.fulfill({ json: file }));

		await page.goto(urlOf(NEW));
		await page.getByRole('button', { name: `확인 못 함 ${unlisted + 1}개` }).click();
		await expect(
			page.getByRole('dialog').getByRole('row').filter({ hasText: target.name })
		).toContainText('확인 요청이 실패함');
		await page.keyboard.press('Escape');
		await expect(rowOf(page, target.name)).toHaveCount(0);
	});

	test('없는 버전과 받지 못한 자료를 그대로 알린다', async ({ page }) => {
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

	test('답하지 않는 요청이 있으면 다시 받아 보여준다', async ({ page }) => {
		const asked = new Set<string>();
		// 의존성 목록, 제품 목록, 제품 하나의 첫 요청에는 답하지 않는다.
		await page.route(/\/(data\/boms\/.+|data\/db\/tomcat|stack)\.json$/, (route) => {
			const url = route.request().url();
			if (asked.has(url)) return route.continue();
			asked.add(url);
		});
		await page.goto(urlOf(NEW));
		await expect(rowOf(page, 'Apache Tomcat')).toBeVisible({ timeout: 15_000 });
		// 의존성 화면이 받는 BOM, 확인 결과, 취약점 목록과 위의 둘.
		expect(asked.size).toBe(5);
	});

	test('영어와 일본어 화면도 그 언어로 적는다', async ({ page }) => {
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
