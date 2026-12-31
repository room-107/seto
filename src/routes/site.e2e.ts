import { expect, test, type Locator, type Page } from '@playwright/test';
import type { PackageData, SiteIndex } from '#lib/data/types.ts';

/** 데이터를 다 받은 버전 표의 줄. 미리 만든 HTML의 앞부분은 세지 않는다. */
const versionRows = (page: Page) => page.locator('.table-scroll.panel:not(.preview *) tbody tr');

/** 미리 만든 HTML에 든 버전 표의 앞부분. */
const previewRows = (page: Page) => page.locator('.preview tbody tr');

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

/** 여러 항목을 켜고 끄는 선택 상자에서 항목을 누른다. 목록은 열린 채로 남는다. */
async function toggle(page: Page, label: string, option: string) {
	const trigger = page.getByRole('combobox', { name: label, exact: true });
	if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click();
	await page.getByRole('option', { name: option, exact: true }).click();
}

test.describe('메인 표의 너비', () => {
	for (const locale of ['ko', 'en', 'ja']) {
		for (const width of [1280, 1440]) {
			test(`${locale} ${width}px에서 가로로 밀지 않아도 모든 열이 보인다`, async ({ page }) => {
				await page.setViewportSize({ width, height: 900 });
				await page.goto(`/${locale}`, { waitUntil: 'networkidle' });
				const table = page.locator('.table-scroll');
				await expect(table.locator('tbody tr').first()).toBeVisible();
				await page.evaluate(() => document.fonts.ready);
				expect(await table.evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
			});
		}
	}
});

test.describe('메인 표의 순서', () => {
	const rows = (page: Page) => page.locator('.table-scroll tbody tr');
	const names = (page: Page) => rows(page).locator('a').allTextContents();
	const cells = (page: Page, column: number) =>
		rows(page).locator(`td:nth-child(${column})`).allTextContents();
	const header = (page: Page, name: string) => page.getByRole('columnheader', { name });
	const button = (page: Page, name: string) => header(page, name).getByRole('button');
	const isSorted = <T>(values: T[], ordered: (before: T, after: T) => boolean) =>
		values.every((value, index) => index === 0 || ordered(values[index - 1], value));
	const alphabet = (name: string) => name.replace(/^[^\p{L}\p{N}]+/u, '').toLowerCase();

	test('기본은 언어와 상관없이 많이 쓰는 것부터고, 미리 그린 화면도 같다', async ({ page, browser }) => {
		await page.goto('/ko');
		await expect(rows(page).first()).toBeVisible();
		const shown = await names(page);
		const { packages } = await (await page.request.get('/data/index.json')).json();
		expect(shown).toEqual(packages.map(({ name }: { name: string }) => name));
		// 아무 열도 정렬한 것으로 보이지 않는다.
		await expect(page.locator('th[aria-sort]')).toHaveCount(0);

		// 스크립트 없이 여는 화면이 미리 그린 화면이다.
		const still = await browser.newContext({ javaScriptEnabled: false });
		const drawn = await still.newPage();
		await drawn.goto('/ko');
		expect(await names(drawn)).toEqual(shown);
		await still.close();

		await page.goto('/en');
		await expect(rows(page).first()).toBeVisible();
		expect(await names(page)).toEqual(shown);
	});

	test('열 머리를 누르면 내림차순, 오름차순, 기본 순서로 바뀐다', async ({ page }) => {
		await page.goto('/ko');
		await expect(rows(page).first()).toBeVisible();
		const initial = await names(page);
		const total = header(page, '등록된 취약점');
		await expect(total).not.toHaveAttribute('aria-sort');

		await total.getByRole('button').click();
		await expect(total).toHaveAttribute('aria-sort', 'descending');
		await expect(page).toHaveURL(/\?sort=-total$/);
		const counts = (await cells(page, 6)).map((text) => Number(text.replace(/\D/g, '')));
		expect(isSorted(counts, (before, after) => before >= after)).toBe(true);

		await total.getByRole('button').click();
		await expect(total).toHaveAttribute('aria-sort', 'ascending');
		await expect(page).toHaveURL(/\?sort=total$/);

		await total.getByRole('button').click();
		await expect(total).not.toHaveAttribute('aria-sort');
		await expect(page).toHaveURL(/\/ko$/);
		expect(await names(page)).toEqual(initial);

		// 이름은 알파벳순부터 시작한다.
		const name = header(page, '패키지');
		await button(page, '패키지').click();
		await expect(name).toHaveAttribute('aria-sort', 'ascending');
		await expect(page).toHaveURL(/\?sort=name$/);
		const upward = (await names(page)).map(alphabet);
		expect(isSorted(upward, (before, after) => before <= after)).toBe(true);
		await button(page, '패키지').click();
		await expect(name).toHaveAttribute('aria-sort', 'descending');
		expect((await names(page)).map(alphabet)).toEqual(upward.toReversed());
		await button(page, '패키지').click();
		await expect(name).not.toHaveAttribute('aria-sort');
		await expect(page).toHaveURL(/\/ko$/);
		expect(await names(page)).toEqual(initial);
	});

	test('취약점이 없는 패키지는 날짜를 어느 쪽으로 정렬해도 맨 뒤다', async ({ page }) => {
		for (const sort of ['-published', 'published']) {
			await page.goto(`/ko?sort=${sort}`);
			await expect(header(page, '최근 취약점 공개일')).toHaveAttribute(
				'aria-sort',
				sort === 'published' ? 'ascending' : 'descending'
			);
			const dates = await cells(page, 4);
			const known = dates.filter((date) => date !== '-');
			expect(known.length).toBeLessThan(dates.length);
			expect(dates.slice(0, known.length)).toEqual(known);
			const inOrder = sort === 'published' ? known.toSorted() : known.toSorted().toReversed();
			expect(known).toEqual(inOrder);
		}
	});

	test('정렬은 필터, 검색, 언어 바꾸기와 같이 쓴다', async ({ page }) => {
		await page.goto('/ko?sort=-released');
		await expect(rows(page).first()).toBeVisible();
		await choose(page, '역할', '백엔드');
		await expect(page).toHaveURL(/sort=-released/);
		await expect(page).toHaveURL(/role=backend/);
		await page.getByRole('searchbox').pressSequentially('spring');
		await expect(page).toHaveURL(/q=spring/);
		await expect(rows(page).first()).toContainText(/spring/i);
		const found = await names(page);
		const dates = await cells(page, 3);
		expect(dates).toEqual(dates.toSorted().toReversed());

		await choose(page, '화면 언어', 'English');
		await expect(page).toHaveURL(/\/en\?.*sort=-released/);
		await expect(header(page, 'Latest release')).toHaveAttribute('aria-sort', 'descending');
		expect(await names(page)).toEqual(found);
	});
});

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
		await toggle(page, '표시', '프리릴리스');
		await expect(page).toHaveURL(/pre=1/);
		await expect(versionRows(page).first()).toContainText('canary');
		await expect(page.getByRole('option', { name: '프리릴리스' })).toHaveAttribute(
			'aria-selected',
			'true'
		);
		// 지원 종료 버전이 없는 패키지에는 그 항목을 두지 않는다.
		await expect(page.getByRole('option')).toHaveCount(1);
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

	test('별도 버전인 관련 패키지는 버전 표 아래에서 따로 열린다', async ({ page }) => {
		await page.goto('/ko/@sveltejs/kit');
		await page.getByRole('button', { name: /^집계 범위/ }).click();
		const dialog = page.getByRole('dialog');
		await dialog.getByRole('link', { name: '관련 패키지 보기' }).click();
		await expect(dialog).toBeHidden();
		await expect(page.getByRole('columnheader', { name: '선택 모듈' })).toHaveCount(0);
		await page.getByRole('button', { name: /^@sveltejs\/adapter-node 취약점/ }).click();
		await expect(dialog.getByRole('heading', { level: 2 })).toHaveText('@sveltejs/adapter-node');
		expect(new URL(page.url()).searchParams.get('in')).toBe('@sveltejs/adapter-node');
		await dialog.locator('.row-action').first().click();
		await expect(dialog).toContainText('@sveltejs/adapter-node에서 영향받는 버전');
	});

	test('React의 집계 범위는 모달에서 기본 구성과 선택 모듈을 나눠 보여준다', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 800 });
		await page.goto('/ko/react');
		const scope = page.getByRole('button', { name: /^집계 범위/ });
		await expect(scope).toContainText('react, react-dom');
		await scope.click();
		const dialog = page.getByRole('dialog');
		await expect(dialog.getByRole('heading', { level: 2 })).toHaveText('집계 범위');
		await expect(dialog.getByRole('heading', { name: '기본 구성', exact: true })).toBeVisible();
		await expect(dialog.getByRole('listitem').filter({ hasText: /^react-dom$/ })).toBeVisible();
		await expect(dialog.getByRole('listitem').filter({ hasText: /^react-server-dom-webpack$/ })).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
		await expect(scope).toBeFocused();
	});

	test('본체와 같이 설치되는 패키지의 취약점은 본체 버전에 합쳐 센다', async ({ page }) => {
		// 건수는 수집할 때마다 달라진다. 지금 데이터의 건수와 같은지 본다.
		const data = await (await page.request.get('/data/npm/nuxt.json')).json();
		const entry = data.versions.find((version: { version: string }) => version.version === '4.6.1');
		await page.goto('/ko/nuxt?at=4.6.1');
		const dialog = page.getByRole('dialog');
		await expect(dialog.locator('.row-action')).toHaveCount(entry.vulns.length);
		await expect(dialog.locator('.package').first()).toHaveText(/^@nuxt\//);
	});

	test('한 버전에 기본 구성과 선택 모듈이 모두 걸려도 두 범위를 따로 연다', async ({ page }) => {
		const data: PackageData = await (await page.request.get('/data/maven/spring-framework.json')).json();
		const mvc = 'org.springframework:spring-webmvc';
		const entry = data.versions.find(
			(version) => !version.prerelease && version.vulns.length && version.related?.[mvc]?.length
		);
		if (!entry?.related) throw new Error('기본 구성과 MVC가 모두 걸린 정식 버전을 찾지 못함');
		const optionalIds = new Set(data.related.flatMap((pkg) =>
			(entry.related?.[pkg.name] ?? []).map((index) => pkg.vulnerabilities[index].id)
		));
		await page.goto(`/ko/spring-framework?q=${entry.version}`);
		await expect(page.getByRole('columnheader', { name: '기본 구성' })).toBeVisible();
		const base = page.getByRole('button', { name: `${entry.version} 취약점 ${entry.vulns.length}건 보기`, exact: true });
		const optional = page.getByRole('button', {
			name: `${entry.version} 선택 모듈 취약점 ${optionalIds.size}건 보기`,
			exact: true
		});
		const dialog = page.getByRole('dialog');
		await base.click();
		await expect(dialog).toContainText('기본 구성:');
		await expect(dialog.locator('.row-action')).toHaveCount(entry.vulns.length);
		await expect(dialog.locator('.package').filter({ hasText: mvc })).toHaveCount(0);
		await page.keyboard.press('Escape');
		await optional.click();
		await expect(dialog.getByRole('heading', { level: 2 })).toHaveText(`Spring Framework ${entry.version} 선택 모듈`);
		await expect(dialog.locator('.row-action')).toHaveCount(optionalIds.size);
		await choose(page, '선택 모듈', `spring-webmvc (${entry.related[mvc].length}건)`);
		expect(new URL(page.url()).searchParams.get('in')).toBe(mvc);
		await expect(dialog.locator('.row-action')).toHaveCount(entry.related[mvc].length);
		await page.reload();
		await expect(dialog.locator('.row-action')).toHaveCount(entry.related[mvc].length);
		await expect(dialog.locator('.package').first()).toHaveText(mvc);
	});

	test('권장 버전의 선택 모듈에 취약점이 남아 있으면 표, 목록, 비교에 건수를 적는다', async ({ page }) => {
		const data: PackageData = await (
			await page.request.get('/data/maven/spring-framework.json')
		).json();
		const mvc = 'org.springframework:spring-webmvc';
		// 지금 데이터에 그런 권장 버전이 없을 수 있어, 권장 버전의 모듈에 취약점 하나를 걸어 둔다.
		const current = data.versions.find((entry) => entry.vulns.length && !entry.prerelease && entry.safe);
		const target = data.versions.find((entry) => entry.version === current?.safe);
		if (!current || !target) throw new Error('권장 버전이 있는 버전이 없다');
		target.related = { [mvc]: [0] };
		await page.route('**/data/maven/spring-framework.json', (route) => route.fulfill({ json: data }));

		await page.goto(`/ko/spring-framework?q=${current.version}`);
		const row = versionRows(page).filter({ hasText: target.version }).first();
		await expect(row).toContainText('선택 모듈 취약점 1건');
		await row.locator('.row-action').click();
		const named = `${target.version} (선택 모듈 취약점 1건)`;
		await expect(page.getByRole('dialog')).toContainText(`권장 버전 ${named}`);
		await page.goto(`/ko/spring-framework?view=compare&from=${current.version}&to=${current.version}`);
		await expect(page.getByRole('button', { name: `권장 버전 ${named} 고르기` })).toBeVisible();
	});

	test('메이저 안의 계열을 따로 지원하는 제품은 메이저가 아니라 계열이라고 적는다', async ({ page }) => {
		await page.goto('/ko/php?major=8.1&eol=1');
		await expect(versionRows(page).first()).toContainText('상위 계열');
		await expect(versionRows(page).first()).not.toContainText('메이저');
		await page.goto('/ko/next?major=14');
		await expect(versionRows(page).first()).toContainText('상위 메이저');
	});

	test('묶인 패키지의 이름으로 검색하면 프레임워크가 나온다', async ({ page }) => {
		await page.goto('/ko?q=spring-webmvc');
		await expect(page.locator('a[href$="/ko/spring-framework"]').first()).toBeVisible();
	});

	test('CVSS, EPSS, 권장 버전 머리의 정보 아이콘에 설명이 뜬다', async ({ page }) => {
		const hint = '30일 안에 공격에 쓰일 확률';
		await page.goto('/ko/react');
		await expect(versionRows(page).first()).toBeVisible();
		await expect(page.locator('thead .info')).toHaveCount(3);
		await page.getByRole('button', { name: hint }).hover();
		await expect(page.getByRole('tooltip', { name: hint })).toBeVisible();
		const rule = '같은 메이저에서 알려진 취약점이 없는 가장 새로운 정식 버전';
		await page.getByRole('button', { name: rule }).hover();
		await expect(page.getByRole('tooltip', { name: rule })).toBeVisible();
		await expect(page.locator('footer')).not.toContainText('행을 누르면');
	});

	for (const path of ['/spring-framework', '/django', '/postgresql', '/echo']) {
		test(`${path} 화면이 열리고 행에서 목록이 열린다`, async ({ page }) => {
			await page.goto(`/ko${path}`);
			await page.locator('tr.clickable .row-action').first().click();
			await expect(page.getByRole('dialog').locator('.row-action').first()).toBeVisible();
		});
	}

	for (const { slug, name, scope } of [
		{ slug: 'mysql', name: 'MySQL', scope: 'MySQL Server 자체만 집계합니다.' },
		{ slug: 'redis', name: 'Redis', scope: 'Redis 서버만 집계합니다.' },
		{ slug: 'mariadb', name: 'MariaDB', scope: 'MariaDB Community Server의 공식 목록' },
		{ slug: 'oracle-database', name: 'Oracle Database', scope: '출시일을 확인한 Oracle Database RU' }
	]) {
		test(`${name}: 홈에서 찾아 서버의 집계 범위와 버전을 확인한다`, async ({ page }) => {
			await page.goto(`/ko?q=${encodeURIComponent(name)}`);
			await page.getByRole('link', { name, exact: true }).click();
			await expect(page).toHaveURL(new RegExp(`/ko/${slug}$`));
			await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
			await expect(page.locator('.panel.notice').filter({ hasText: scope })).toBeVisible();
			await expect(versionRows(page).first()).toBeVisible();
		});
	}
});

test.describe('지원 종료', () => {
	const eolRows = (page: Page) => versionRows(page).filter({ hasText: '지원 종료' });

	test('지원이 끝난 계열의 버전에는 표시가 붙는다', async ({ page }) => {
		await page.goto('/ko/postgresql?major=14&eol=1');
		const rows = await countRows(versionRows(page));
		await expect(eolRows(page)).toHaveCount(rows);
		// 취약점이 걸리지 않은 버전도 취약점이 없다고 적지 않는다.
		await expect(versionRows(page).filter({ hasText: '알려진 취약점 없음' })).toHaveCount(0);
	});

	test('지원 종료 버전은 켰을 때만 보이고, 그 주소로 바로 들어와도 같은 화면이다', async ({
		page
	}) => {
		await page.goto('/ko/postgresql');
		const supported = await countRows(versionRows(page));
		await expect(eolRows(page)).toHaveCount(0);

		await toggle(page, '표시', '지원 종료');
		await expect(page).toHaveURL(/\/ko\/postgresql\?eol=1$/);
		await expect(eolRows(page).first()).toBeVisible();
		const all = await countRows(versionRows(page));
		expect(all).toBeGreaterThan(supported);

		await page.goto('/ko/postgresql?eol=1');
		await expect(versionRows(page)).toHaveCount(all);
		await expect(page.getByRole('combobox', { name: '표시' })).toContainText('1');

		// 다시 끄면 주소에서 빠지고 지원 중인 버전만 남는다.
		await toggle(page, '표시', '지원 종료');
		await expect(page).toHaveURL(/\/ko\/postgresql$/);
		await expect(versionRows(page)).toHaveCount(supported);
	});

	test('숨긴 지원 종료 버전만 조건에 맞으면 몇 개인지 알리고 바로 보여준다', async ({ page }) => {
		await page.goto('/ko/postgresql?major=14');
		const show = page.getByRole('button', { name: /^지원 종료 버전 \d+개 보기$/ });
		const count = Number((await show.textContent())?.match(/\d+/)?.[0]);
		await show.click();
		await expect(page).toHaveURL(/major=14&eol=1$/);
		await expect(versionRows(page)).toHaveCount(count);
		await expect(eolRows(page)).toHaveCount(count);
	});

	test('지원 종료 버전의 목록에는 그 뒤의 취약점이 없을 수 있다고 적는다', async ({ page }) => {
		await page.goto('/ko/postgresql?major=14&eol=1');
		await page.locator('tr.clickable .row-action').first().click();
		await expect(page.getByRole('dialog')).toContainText(
			/이 계열은 \d{4}-\d{2}-\d{2}에 지원이 끝났습니다\. 그 뒤에 공개된 취약점은 여기에 없을 수 있습니다\./
		);
	});

	test('지원 종료 버전이 없는 패키지에는 안내가 없다', async ({ page }) => {
		await page.goto('/ko/next');
		await expect(versionRows(page).first()).toBeVisible();
		await expect(page.getByText('지원이 끝난 계열은')).toHaveCount(0);
	});
});

test.describe('안내와 갱신 시각', () => {
	test('머리 막대의 안내 버튼이 사이트의 한계를 적은 모달을 연다', async ({ page }) => {
		await page.goto('/ko');
		await expect(page.getByRole('link', { name: 'next', exact: true })).toBeVisible();

		await page.getByRole('button', { name: '안내', exact: true }).click();
		const dialog = page.getByRole('dialog');
		await expect(dialog.getByRole('heading', { name: '안내', exact: true })).toBeVisible();
		await expect(dialog).toContainText('실시간이 아닙니다.');
		await expect(dialog.getByRole('link', { name: 'GitHub 저장소' })).toHaveAttribute(
			'href',
			'https://github.com/room-107/seto'
		);

		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
	});

	test('영어 화면의 안내는 영어로 나온다', async ({ page }) => {
		await page.goto('/en');
		await expect(page.getByRole('link', { name: 'next', exact: true })).toBeVisible();
		await page.getByRole('button', { name: 'About', exact: true }).click();
		await expect(page.getByRole('dialog')).toContainText('It is not real time.');
	});

	test('바닥글에 마지막으로 갱신한 시각이 있다', async ({ page }) => {
		await page.goto('/ko');
		await expect(page.getByRole('contentinfo')).toContainText(
			/최근 갱신 \d{4}-\d{2}-\d{2} \d{2}:\d{2} KST/
		);
	});
});

test.describe('제조사 자료로 보충', () => {
	type Item = { id: string; unreviewed?: true; widened?: object[]; package?: string; links: { url: string }[] };
	type Found = { slug: string; version: string; item: Item };

	/** 보충한 취약점은 출처가 등록하면 사라진다. 지금 데이터에서 하나를 찾아 쓴다. */
	async function findItem(page: Page, matches: (item: Item) => boolean): Promise<Found | undefined> {
		const index = await (await page.request.get('/data/index.json')).json();
		for (const summary of index.packages.filter((item: { ecosystem: string }) => item.ecosystem !== 'db')) {
			const data = await (
				await page.request.get(`/data/${summary.ecosystem}/${summary.slug}.json`)
			).json();
			const at = data.vulnerabilities.findIndex((item: Item) => matches(item) && !item.package);
			const entry = data.versions.find(
				(version: { vulns: number[]; prerelease?: true }) =>
					!version.prerelease && version.vulns.includes(at)
			);
			if (at >= 0 && entry) {
				return { slug: summary.slug, version: entry.version, item: data.vulnerabilities[at] };
			}
		}
		return undefined;
	}

	const open = async (page: Page, { slug, version, item }: Found) => {
		await page.goto(`/ko/${slug}?at=${encodeURIComponent(version)}`);
		const dialog = page.getByRole('dialog');
		const row = dialog.locator('tr', { has: page.locator(`[data-id="${item.id}"]`) });
		return { dialog, row };
	};

	test('출처에 없는 취약점은 목록과 상세에 검토 전이라고 적는다', async ({ page }) => {
		const found = await findItem(page, (item) => !!item.unreviewed);
		test.skip(!found, '지금 데이터에 검토 전인 취약점이 없다');
		if (!found) return;

		const { dialog, row } = await open(page, found);
		await expect(row).toContainText('검토 전');
		await row.locator('.row-action').click();
		await expect(dialog.getByRole('heading', { level: 2 })).toHaveText(found.item.id);
		await expect(dialog.getByRole('note')).toContainText('출처 검토 전');
		await expect(dialog.locator(`a[href="${found.item.links[0].url}"]`)).toBeVisible();
	});

	test('제조사 범위를 더한 취약점은 상세에 그렇게 적는다', async ({ page }) => {
		const found = await findItem(page, (item) => !!item.widened && !item.unreviewed);
		test.skip(!found, '지금 데이터에 범위를 더한 취약점이 없다');
		if (!found) return;

		const { dialog, row } = await open(page, found);
		await row.locator('.row-action').click();
		await expect(dialog.getByRole('heading', { level: 2 })).toHaveText(found.item.id);
		await expect(dialog.getByRole('note')).toContainText('제조사 공지 범위 추가');
	});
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

test.describe('실패한 화면', () => {
	// 리다이렉트가 Go 페이지의 데이터 요청을 홈으로 보냈을 때와 같은 상황을 만든다.
	test('다른 페이지의 데이터가 오면 500 그림으로 안내하고 목록으로 돌아갈 수 있다', async ({ page }) => {
		await page.goto('/ko');
		await page.route('**/ko/react/__data.json*', async (route) => {
			const home = new URL('/ko/__data.json', route.request().url()).href;
			await route.fulfill({ response: await route.fetch({ url: home }) });
		});
		await page.locator('a[href$="/ko/react"]').first().click();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('문제가 생겼습니다');
		await expect(page.getByRole('img', { name: '500' })).toBeVisible();
		await page.getByRole('link', { name: '기술 스택 목록으로' }).click();
		await expect(page).toHaveURL(/\/ko$/);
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

	test('갈림길(/)은 색인을 막지 않고 기본 언어의 홈을 대표 주소로 알린다', async ({ request }) => {
		// 브라우저로 열면 언어 주소로 넘어가므로 미리 만든 HTML을 그대로 읽는다.
		const html = await (await request.get('/')).text();
		expect(html).not.toContain('noindex');
		expect(html).toMatch(/<link rel="canonical" href="https:\/\/[^"]+\/en"/);
	});

	test('갈림길(/)에 사이트 이름과 PNG 아이콘이 있다', async ({ request }) => {
		const html = await (await request.get('/')).text();
		const json = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)?.[1] ?? '';
		expect(JSON.parse(json)).toMatchObject({
			'@type': 'WebSite',
			name: 'SETO',
			url: expect.stringMatching(/^https:\/\/[^/]+\/$/)
		});
		const icon = html.match(/<link rel="icon" type="image\/png"[^>]* href="([^"]+)"/)?.[1] ?? '';
		expect((await request.get(icon)).headers()['content-type']).toBe('image/png');
	});

	test('이름이 같은 패키지는 제목과 머리에 저장소 이름이 붙는다', async ({ page, request }) => {
		for (const [slug, label] of [
			['redis-js', 'redis (npm)'],
			['redis-py', 'redis (PyPI)'],
			['redis', 'Redis'],
			['next', 'next']
		]) {
			const html = await (await request.get(`/ko/${slug}`)).text();
			expect(html).toContain(`<title>${label} 버전별 취약점(CVE) · SETO</title>`);
		}
		await page.goto('/ko/redis-js');
		await expect(versionRows(page).first()).toBeVisible();
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('redis (npm)');
		await expect(page).toHaveTitle('redis (npm) 버전별 취약점(CVE) · SETO');
	});

	test('패키지 화면에 미리보기와 검색엔진 정보가 있다', async ({ page }) => {
		await page.goto('/ja/next');
		const meta = (name: string) => page.locator(`meta[property="${name}"], meta[name="${name}"]`);
		await expect(page).toHaveTitle('next バージョン別の脆弱性(CVE) · SETO');
		await expect(meta('og:title')).toHaveAttribute('content', 'next バージョン別の脆弱性(CVE) · SETO');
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

	test('미리 만든 HTML의 본문에 최근 취약점이 있고 설명문은 패키지마다 다르다', async ({ request }) => {
		const { packages }: SiteIndex = await (await request.get('/data/index.json')).json();
		const recent = packages.find(({ slug }) => slug === 'next')?.recent;
		if (!recent) throw new Error('next의 최근 취약점이 없음');
		const read = async (path: string) => (await request.get(path)).text();
		const html = await read('/ko/next');
		// 설명문에도 번호가 있어 본문만 본다.
		expect(html.slice(html.indexOf('<body'), html.indexOf('</main>'))).toContain(recent.id);
		const description = (page: string) => page.match(/<meta name="description" content="([^"]+)"/)?.[1];
		expect(description(html)).toContain(recent.id);
		expect(description(await read('/ko/django'))).not.toBe(description(html));
	});

	test('스크립트 없이도 버전 표의 앞부분이 보이고, 다 받은 표와 같은 줄이다', async ({ page, browser }) => {
		const context = await browser.newContext({ javaScriptEnabled: false });
		const still = await context.newPage();
		const texts = (rows: Locator) =>
			rows.evaluateAll((each) =>
				each.slice(0, 20).map((row) => row.textContent?.replace(/\s+/g, ' ').trim())
			);
		// 버전이 많은 것, 선택 모듈이 있는 것, 지원 종료 버전을 숨기는 것, 20줄이 안 되는 것
		for (const slug of ['next', 'spring-boot', 'postgresql', 'gorm', 'jsonwebtoken-rs']) {
			await still.goto(`/ko/${slug}`);
			await page.goto(`/ko/${slug}`);
			await expect(previewRows(still).first()).toBeVisible();
			await expect(versionRows(page).first()).toBeVisible();
			expect(await texts(previewRows(still)), slug).toEqual(await texts(versionRows(page)));
		}
		await context.close();
	});

	test('스크립트 파일을 하나 못 받아도 미리 만든 본문이 남고 색인을 막지 않는다', async ({
		page,
		request
	}) => {
		const html = await (await request.get('/ko/next')).text();
		const files = new Set(html.match(/_app\/immutable\/[\w./-]+\.js/g));
		expect(files.size).toBeGreaterThan(0);
		for (const file of files) {
			await page.route(`**/${file}`, (route) => route.abort());
			await page.goto('/ko/next', { waitUntil: 'networkidle' });
			await expect(page.getByRole('heading', { level: 1 }), file).toHaveText('next');
			await expect(page.locator('meta[name="robots"]'), file).toHaveCount(0);
			await page.unrouteAll();
		}
	});

	test('조건이 든 주소는 데이터를 받기 전에 조건과 다른 줄을 보여주지 않는다', async ({ page }) => {
		const waiting = page.getByRole('status', { name: '버전 목록을 불러오는 중입니다.' });
		const expectWaiting = async () => {
			await page.goto('/ko/next?major=14');
			await expect(waiting).toBeVisible();
			await expect(previewRows(page).filter({ visible: true })).toHaveCount(0);
			await page.goto('/ko/next');
			await expect(waiting).toBeHidden();
			await expect(previewRows(page).filter({ visible: true })).toHaveCount(20);
		};
		await page.route('**/data/npm/next.json', () => {});
		await expectWaiting();
		// 스크립트가 켜지기 전의 미리 만든 HTML에서도 그렇다.
		await page.route('**/_app/**/*.js', (route) => route.abort());
		await expectWaiting();
	});

	test('패키지 화면은 쓰는 로고만 받는다', async ({ page, request }) => {
		const requested: string[] = [];
		page.on('request', (each) => requested.push(new URL(each.url()).pathname));
		await page.goto('/ko/redis-js');
		await expect(versionRows(page).first()).toBeVisible();
		await page.waitForLoadState('networkidle');
		const hrefs = await page
			.locator('main use')
			.evaluateAll((uses) => uses.map((use) => use.getAttribute('href') ?? ''));
		expect(hrefs.length).toBeGreaterThan(1);
		for (const href of new Set(hrefs)) {
			const [file, id] = href.split('#');
			expect(await (await request.get(file)).text()).toContain(`<symbol id="${id}"`);
			expect(requested).toContain(file);
		}
		expect(requested).not.toContain('/icons.svg');
	});

	test('같은 분야 패키지의 링크로 다른 패키지 화면에 간다', async ({ page }) => {
		await page.goto('/ko/redis-js');
		await page.getByRole('link', { name: /^redis \(PyPI\)/ }).click();
		await expect(page).toHaveURL(/\/ko\/redis-py$/);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('redis (PyPI)');
		await expect(page).toHaveTitle('redis (PyPI) 버전별 취약점(CVE) · SETO');
		const { versions } = (await (await page.request.get('/data/pypi/redis-py.json')).json()) as PackageData;
		await expect(versionRows(page).first()).toContainText(
			versions.find(({ prerelease }) => !prerelease)?.version ?? ''
		);
	});

	test('최근 취약점의 번호를 누르면 상세가 열린다', async ({ page }) => {
		const { packages }: SiteIndex = await (await page.request.get('/data/index.json')).json();
		const id = packages.find(({ slug }) => slug === 'next')?.recent?.id;
		if (!id) throw new Error('next의 최근 취약점이 없음');
		await page.goto('/ko/next');
		await expect(versionRows(page).first()).toBeVisible();
		await page.getByRole('main').getByRole('button', { name: id, exact: true }).click();
		await expect(page.getByRole('dialog').getByRole('heading', { level: 2 })).toHaveText(id);
		expect(new URL(page.url()).searchParams.get('cve')).toBe(id);
	});

	test('사이트맵에는 내용이 바뀐 날을 적는다', async ({ request }) => {
		const index: SiteIndex = await (await request.get('/data/index.json')).json();
		const next = index.packages.find(({ slug }) => slug === 'next');
		if (!next) throw new Error('next가 없음');
		const sitemap = await (await request.get('/sitemap.xml')).text();
		const lastmod = (path: string) =>
			sitemap
				.split('\n')
				.find((line) => line.includes(`${path}</loc>`))
				?.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1];
		expect(lastmod('/ko/next')).toBe(
			[next.latestReleased, next.recent?.published ?? ''].sort().at(-1)
		);
		expect(lastmod('/ko')).toBe(index.updatedAt?.slice(0, 10));
		expect(lastmod('/ko/check')).toBeUndefined();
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


test('패키지 머리의 버튼 글자가 줄바꿈되지 않는다', async ({ page }) => {
	await page.goto('/en/spring-boot');
	const labels = page.locator('.heading .action-label');
	await expect(labels).toHaveCount(2);
	for (const width of [1280, 1100, 800]) {
		await page.setViewportSize({ width, height: 800 });
		const lines = await labels.evaluateAll((elements) =>
			elements.map((element) => {
				const text = document.createRange();
				text.selectNodeContents(element);
				return text.getClientRects().length;
			})
		);
		expect(lines, `${width}px`).toEqual([1, 1]);
	}
});
