import { expect, test, type Page, type Request } from '@playwright/test';
import type { PackageData, VersionEntry } from '#lib/data/types.ts';
import { readBom, type BomFile } from '#lib/stack/bom.ts';
import { CORS, serveOsv, type OsvAnswers } from './osv-server.ts';
import { countChanges } from './row-counts.ts';

// 건수와 버전 목록은 수집할 때마다 달라진다. 지금 데이터에서 버전을 찾아 쓴다.
async function load(page: Page, path: string): Promise<PackageData> {
	return (await page.request.get(`/data/${path}.json`)).json();
}

function find(data: PackageData, matches: (entry: VersionEntry) => boolean): VersionEntry {
	const entry = data.versions.find(matches);
	if (!entry) throw new Error(`${data.slug}: 조건에 맞는 버전이 없다`);
	return entry;
}

const isAffected = (entry: VersionEntry) =>
	!entry.prerelease && !entry.eol && entry.vulns.length > 0;

/** GitHub 대신 답한다. 저장소 하나에 이 파일들이 있는 것처럼 한다. */
async function serveRepository(page: Page, files: Record<string, string>) {
	await page.route('https://api.github.com/**', (route) =>
		route.fulfill({
			headers: CORS,
			json: {
				truncated: false,
				tree: Object.entries(files).map(([path, text]) => ({
					path,
					type: 'blob',
					size: text.length
				}))
			}
		})
	);
	await page.route('https://raw.githubusercontent.com/**', (route) => {
		const path = Object.keys(files).find((name) => route.request().url().endsWith(`/${name}`));
		return route.fulfill({ headers: CORS, body: files[path ?? ''] });
	});
}

const advisory = (id: string, name: string, more: object = {}) => ({
	id,
	summary: `${id} in ${name}`,
	details: 'An attacker can read files.',
	published: '2026-03-04T00:00:00Z',
	database_specific: { severity: 'HIGH' },
	affected: [
		{
			package: { name, ecosystem: 'npm' },
			ranges: [{ type: 'SEMVER', events: [{ introduced: '0' }, { fixed: '1.4.0' }] }]
		}
	],
	...more
});

/** 돌려받은 함수를 부를 때까지 OSV의 답을 늦춘다. serveOsv 뒤에 부른다. */
async function holdOsv(page: Page): Promise<() => void> {
	let release = () => {};
	const released = new Promise<void>((resolve) => (release = resolve));
	await page.route('https://api.osv.dev/**', async (route) => {
		await released;
		await route.fallback();
	});
	return release;
}

/** 저장소를 점검하고, OSV의 답을 기다리는 시간이 지나게 한다. page.clock을 먼저 설치한다. */
async function passFirstWait(page: Page, submit: () => Promise<void>) {
	const asked = page.waitForRequest('https://api.osv.dev/**');
	await submit();
	await asked;
	await page.clock.fastForward(10_000);
}

// 다른 테스트가 등록되지 않은 이름을 넣어도 진짜 OSV로 나가지 않게 한다.
test.beforeEach(async ({ page }) => {
	await serveOsv(page);
});

const answerWith = (page: Page, status: number, headers: Record<string, string> = {}) =>
	page.route('https://api.github.com/**', (route) =>
		route.fulfill({
			status,
			headers: {
				...CORS,
				'access-control-expose-headers': Object.keys(headers).join(','),
				...headers
			},
			json: {}
		})
	);

/** 스크립트가 다 붙은 입력 화면을 연다. */
const open = (page: Page) => page.goto('/ko/check', { waitUntil: 'networkidle' });

async function checkAddress(page: Page, address: string) {
	await page.getByRole('textbox', { name: '공개 GitHub 저장소 주소' }).fill(address);
	await page.getByRole('button', { name: '점검', exact: true }).click();
}

const fileOf = (name: string, text: string) => ({
	name,
	mimeType: 'text/plain',
	buffer: Buffer.from(text)
});

const known = (page: Page) => page.getByRole('region', { name: /스택별 취약점/ });
const unknown = (page: Page) => page.getByRole('region', { name: /확인하지 못한 스택/ });
/** 표 아래에 접어 둔, 등록되지 않은 스택의 줄. */
const folded = (page: Page) =>
	page.locator('#unknown').getByRole('button', { name: /^아직 등록되지 않은 스택/ });
const rowOf = (table: ReturnType<typeof known>, name: string) =>
	table.getByRole('row').filter({ hasText: name });

const manifest = (dependencies: Record<string, string>) => JSON.stringify({ dependencies });

test.describe('내 스택 점검', () => {
	test('저장소의 라이브러리와 데이터베이스를 제품 화면과 같은 건수로 보여준다', async ({
		page
	}) => {
		const [next, postgres] = [await load(page, 'npm/next'), await load(page, 'db/postgresql')];
		const [web, db] = [find(next, isAffected), find(postgres, isAffected)];
		await serveRepository(page, {
			'package.json': manifest({ next: web.version }),
			'infra/docker-compose.yml': `services:\n  db:\n    image: postgres:${db.version}-alpine\n`
		});

		await page.goto('/ko');
		await page.getByRole('link', { name: '내 스택 점검' }).click();
		await checkAddress(page, 'https://github.com/example/shop');

		await expect(page.getByRole('heading', { name: 'example/shop' })).toBeFocused();
		await expect(page).toHaveURL(/\/ko\/check\?view=result$/);
		for (const [data, entry] of [
			[next, web],
			[postgres, db]
		] as const) {
			const row = rowOf(known(page), data.name);
			await expect(row).toContainText(entry.version);
			await expect(row.locator('td').nth(4)).toHaveText(String(entry.vulns.length));
			await row.getByRole('button', { name: /취약점 .*보기/ }).click();
			await expect(page.getByRole('dialog').locator('tbody tr')).toHaveCount(entry.vulns.length);
			await page.keyboard.press('Escape');
			await page.goto(`/ko/${data.slug}?q=${entry.version}`);
			await expect(
				page.getByRole('button', {
					name: `${entry.version} 취약점 ${entry.vulns.length}건 보기`,
					exact: true
				})
			).toBeVisible();
			await page.goBack();
		}
	});

	test('필요한 제품의 데이터만 받고, 넣은 파일의 내용은 어디로도 보내지 않는다', async ({
		page
	}) => {
		const version = find(await load(page, 'npm/next'), isAffected).version;
		const requests: Request[] = [];
		await open(page);
		page.on('request', (request) => requests.push(request));
		await page
			.locator('input[type=file]')
			.setInputFiles([
				fileOf('package.json', manifest({ next: version, 'in-house-secret-lib': '1.0.0' })),
				fileOf('Dockerfile', 'FROM registry.example.internal/secret-team/app:1.0\n')
			]);
		await expect(known(page)).toContainText('next');

		const sent = requests.map((request) => `${request.url()} ${request.postData() ?? ''}`);
		expect(sent.filter((text) => /secret|internal/.test(text))).toEqual([]);
		expect(requests.filter((request) => request.method() !== 'GET')).toEqual([]);
		expect(new Set(requests.map((request) => new URL(request.url()).origin))).toEqual(
			new Set([new URL(page.url()).origin])
		);
		const data = sent.filter((text) => /\/data\/(?!i18n)/.test(text));
		expect(data).toHaveLength(1);
		expect(data[0]).toContain('/data/npm/next.json');
	});

	test('버전을 하나로 정할 수 없으면 까닭을 적고, 고르면 그 결과를 위 표에 넣는다', async ({
		page
	}) => {
		const postgres = await load(page, 'db/postgresql');
		const { version, line, vulns } = find(postgres, isAffected);
		await open(page);
		await page
			.locator('input[type=file]')
			.setInputFiles([
				fileOf('compose.yaml', `services:\n  db:\n    image: postgres:${line}\n`),
				fileOf('package.json', manifest({ 'no-such-library-in-seto': '1.0.0' }))
			]);

		await expect(page.getByRole('button', { name: '확인 못 함 1개' })).toBeVisible();
		await expect(unknown(page).locator('tbody tr')).toHaveCount(1);
		await expect(rowOf(unknown(page), 'PostgreSQL')).toContainText(
			`${line}.x 중 어느 버전인지 알 수 없음`
		);
		await expect(known(page)).toHaveCount(0);

		await page.getByRole('combobox', { name: 'PostgreSQL 버전' }).selectOption(version);
		await expect(rowOf(known(page), 'PostgreSQL').locator('td').nth(4)).toHaveText(
			String(vulns.length)
		);
		// 남은 것은 등록되지 않은 스택뿐이라 표가 없어진다.
		await expect(unknown(page)).toHaveCount(0);
		await expect(folded(page)).toHaveText('아직 등록되지 않은 스택 1개');
		await expect(folded(page)).toBeFocused();
		await expect(page.getByRole('status').filter({ hasText: '위 표에 넣었습니다' })).toBeVisible();

		await page.reload();
		await expect(rowOf(known(page), 'PostgreSQL')).toBeVisible();
	});

	test('버전 없이 적힌 의존성은 스프링 부트의 BOM이 정한 버전으로 점검한다', async ({ page }) => {
		const NAME = 'io.undertow:undertow-core';
		const data = await load(page, 'maven/undertow-core');
		const file: BomFile = await (
			await page.request.get('/data/boms/spring-boot/3.5.json')
		).json();
		const managed = readBom(file, '3.5.0')?.get(NAME)?.version;
		const { version, vulns } = find(data, (entry) => entry.version === managed);
		const pom = `<project>
			<parent><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-parent</artifactId><version>3.5.0</version></parent>
			<artifactId>app</artifactId>
			<dependencies><dependency><groupId>io.undertow</groupId><artifactId>undertow-core</artifactId></dependency></dependencies>
		</project>`;
		await open(page);
		await page.locator('input[type=file]').setInputFiles([fileOf('pom.xml', pom)]);
		const row = rowOf(known(page), NAME);
		await expect(row).toContainText(version);
		await expect(row.locator('td').nth(4)).toHaveText(String(vulns.length));
		await expect(page.getByRole('button', { name: /^확인 못 함/ })).toHaveCount(0);

		// BOM을 받지 못하면 버전을 짐작하지 않는다.
		await page.route('**/data/boms/**', (route) => route.abort());
		await open(page);
		await page.locator('input[type=file]').setInputFiles([fileOf('pom.xml', pom)]);
		await expect(rowOf(unknown(page), NAME)).toContainText('버전을 상위 POM이나 BOM에서 정해');
	});

	test('등록되지 않은 스택은 표에서 빼고 한 줄로 접어, 누르면 전체 목록을 보여준다', async ({
		page
	}) => {
		const { version } = find(await load(page, 'npm/next'), isAffected);
		await open(page);
		await page
			.locator('input[type=file]')
			.setInputFiles([
				fileOf(
					'package.json',
					manifest({ next: version, 'zz-none': '^2.0.0', 'aa-none': '1.0.0' })
				),
				fileOf('Dockerfile', 'FROM example/unknown-image:3\n')
			]);
		await expect(known(page)).toContainText('next');
		await expect(unknown(page)).toHaveCount(0);
		await expect(page.getByRole('button', { name: /^확인 못 함/ })).toHaveCount(0);

		// 위쪽 요약과 표 아래에서 같은 목록을 연다.
		const buttons = page.getByRole('button', { name: '아직 등록되지 않은 스택 3개' });
		await expect(buttons).toHaveCount(2);
		await folded(page).click();
		const dialog = page.getByRole('dialog');
		await expect(dialog.getByRole('heading')).toHaveText('아직 등록되지 않은 스택 3개');
		const rows = dialog.locator('tbody tr');
		await expect(rows).toHaveCount(3);
		await expect(rows.nth(0)).toContainText('aa-none');
		await expect(rows.nth(0)).toContainText('1.0.0');
		await expect(rows.nth(0)).toContainText('package.json');
		await expect(rows.nth(1)).toContainText('Docker 이미지');
		await expect(rows.nth(2)).toContainText('^2.0.0');
		await page.keyboard.press('Escape');
		await expect(folded(page)).toBeFocused();
	});

	test('모두 등록된 스택이면 접은 줄이 없다', async ({ page }) => {
		const { version } = find(await load(page, 'npm/next'), isAffected);
		await open(page);
		await page
			.locator('input[type=file]')
			.setInputFiles([fileOf('package.json', manifest({ next: version }))]);
		await expect(known(page)).toContainText('next');
		await expect(page.getByText('아직 등록되지 않은 스택')).toHaveCount(0);
	});

	test('지원이 끝난 버전은 취약점이 없다고 적지 않고, 제품 화면에서 그 버전이 보이게 연다', async ({
		page
	}) => {
		const node = await load(page, 'db/nodejs');
		const { version } = find(
			node,
			(entry) => Boolean(entry.eol) && !entry.prerelease && !entry.vulns.length
		);
		await open(page);
		await page.locator('input[type=file]').setInputFiles([fileOf('.nvmrc', version)]);

		const row = rowOf(known(page), node.name);
		await expect(row).toContainText('지원 종료');
		await expect(row).not.toContainText('알려진 취약점 없음');
		await expect(page.getByRole('button', { name: /^알려진 취약점 없음/ })).toBeDisabled();
		await row.getByRole('link').click();
		await expect(page).toHaveURL(/\/ko\/nodejs\?eol=1$/);
	});

	test('폴더에서 고른 같은 이름의 파일은 잠금 파일을 쓰지 않고 그렇게 적는다', async ({ page }) => {
		const { version } = find(await load(page, 'npm/next'), isAffected);
		const file = fileOf('package.json', manifest({ next: version }));
		await open(page);
		await page
			.locator('input[type=file]')
			.setInputFiles([file, file, fileOf('package-lock.json', '{"lockfileVersion":3}')]);
		await expect(
			page.getByText('이름이 같은 파일이 있어 잠금 파일은 쓰지 않았습니다.')
		).toBeVisible();
	});
});

test.describe('표가 나오는 순서', () => {
	const answers: OsvAnswers = {
		ids: { 'zz-bad@1.0.0': [['GHSA-aaaa-1']] },
		records: [advisory('GHSA-aaaa-1', 'zz-bad')],
		published: ['zz-good@2.0.0']
	};
	const registered = async (page: Page) => find(await load(page, 'npm/next'), isAffected).version;
	const stackOf = (next: string) => manifest({ next, 'zz-bad': '1.0.0', 'zz-good': '2.0.0' });

	test('저장소는 OSV의 답까지 받아 한 번에 그린다', async ({ page }) => {
		await serveOsv(page, answers);
		await serveRepository(page, { 'package.json': stackOf(await registered(page)) });
		const counts = await countChanges(page);
		await open(page);
		await checkAddress(page, 'github.com/example/shop');
		await expect(rowOf(known(page), 'zz-bad')).toBeVisible();
		expect(await counts()).toEqual([0, 3]);

		// 새로 고쳐도 같다.
		await page.reload();
		await expect(rowOf(known(page), 'zz-bad')).toBeVisible();
		expect(await counts()).toEqual([0, 3]);
	});

	test('공유 링크도 한 번에 그린다', async ({ page }) => {
		await serveOsv(page, answers);
		const counts = await countChanges(page);
		await page.goto(
			`/ko/check#v=1&s=next@${await registered(page)}&o=npm:zz-bad@1.0.0,npm:zz-good@2.0.0&n=3`
		);
		await expect(rowOf(known(page), 'zz-bad')).toBeVisible();
		expect(await counts()).toEqual([0, 3]);
	});

	test('OSV가 늦으면 등록된 것부터 보여주고, 나머지는 한 번에 넣는다', async ({ page }) => {
		await serveOsv(page, answers);
		const answer = await holdOsv(page);
		await serveRepository(page, { 'package.json': stackOf(await registered(page)) });
		const counts = await countChanges(page);
		await page.clock.install();
		await open(page);
		await passFirstWait(page, () => checkAddress(page, 'github.com/example/shop'));
		await expect(page.getByText('라이브러리 2개를 OSV에서 확인하는 중').first()).toBeVisible();
		expect(await counts()).toEqual([0, 1]);
		answer();
		await expect(rowOf(known(page), 'zz-bad')).toBeVisible();
		expect(await counts()).toEqual([0, 1, 3]);
	});

	test('올린 파일은 바로 보여주고, 누른 뒤의 줄은 한 번에 들어온다', async ({ page }) => {
		await serveOsv(page, answers);
		const next = await registered(page);
		const counts = await countChanges(page);
		await open(page);
		await page.locator('input[type=file]').setInputFiles([fileOf('package.json', stackOf(next))]);
		await expect(known(page).locator('tbody tr')).toHaveCount(1);
		await page.getByRole('button', { name: 'OSV에서 확인', exact: true }).click();
		await expect(rowOf(known(page), 'zz-bad')).toBeVisible();
		expect(await counts()).toEqual([0, 1, 3]);
	});
});

test.describe('등록되지 않은 라이브러리', () => {
	const answers: OsvAnswers = {
		ids: { 'zz-bad@1.0.0': [['GHSA-aaaa-1', 'GO-2026-1'], ['GHSA-bbbb-2']] },
		records: [
			advisory('GHSA-aaaa-1', 'zz-bad', {
				aliases: ['CVE-2026-1'],
				summary: '<img src=x onerror=alert(1)> is not escaped',
				references: [
					{ type: 'WEB', url: 'javascript:alert(1)' },
					{ type: 'WEB', url: 'https://example.com/fixed' }
				]
			}),
			advisory('GO-2026-1', 'zz-bad', { aliases: ['CVE-2026-1', 'GHSA-aaaa-1'] }),
			advisory('GHSA-bbbb-2', 'zz-bad', { database_specific: {} })
		],
		published: ['zz-good@2.0.0']
	};
	const libraries = manifest({
		'zz-bad': '1.0.0',
		'zz-good': '2.0.0',
		'zz-in-house': '3.0.0',
		'zz-range': '<4.0.0'
	});

	test('저장소를 점검하면 OSV에서 확인해, 걸린 것과 없는 것을 위 표에 넣는다', async ({ page }) => {
		const osv = await serveOsv(page, answers);
		await serveRepository(page, { 'package.json': libraries });
		await open(page);
		await checkAddress(page, 'github.com/example/shop');

		// 번호 셋 가운데 둘은 같은 취약점이고, 하나는 다음 쪽에 있다.
		const bad = rowOf(known(page), 'zz-bad');
		await expect(bad.locator('td').nth(4)).toHaveText('2');
		await expect(bad).toContainText('OSV에서 확인');
		await expect(bad).toContainText('1.4.0');
		await expect(rowOf(known(page), 'zz-good')).toContainText('알려진 취약점 없음');
		await expect(known(page).getByRole('link')).toHaveCount(0);
		await expect(page.getByRole('button', { name: /^알려진 취약점 없음/ })).toContainText('1');
		// 가장 낮은 버전도 알 수 없는 것은 묻지 않는다.
		expect(osv.sent.join()).not.toContain('zz-range');

		// 공개된 버전인지 알 수 없는 것은 취약점이 없다고 하지 않는다.
		await expect(folded(page)).toHaveText('아직 등록되지 않은 스택 2개');
		await folded(page).click();
		const dialog = page.getByRole('dialog');
		await expect(dialog.getByRole('row', { name: /zz-in-house/ })).toContainText(
			'공개된 버전인지 확인되지 않음'
		);
		await expect(dialog.getByRole('row', { name: /zz-range/ })).toContainText('범위만 적혀 있어');
		await page.keyboard.press('Escape');

		await bad.getByRole('button', { name: 'zz-bad 1.0.0 취약점 2건 보기' }).click();
		await expect(dialog.locator('tbody tr')).toHaveCount(2);
		await dialog.getByRole('button', { name: 'CVE-2026-1' }).click();
		await expect(dialog).toContainText('<img src=x onerror=alert(1)> is not escaped');
		await expect(page.locator('img[src="x"]')).toHaveCount(0);
		await expect(dialog.getByRole('link', { name: 'OSV' })).toHaveAttribute(
			'href',
			'https://osv.dev/vulnerability/GHSA-aaaa-1'
		);
		await expect(dialog.locator('a[href="https://example.com/fixed"]')).toHaveCount(1);
		await expect(dialog.locator('a[href^="javascript"]')).toHaveCount(0);
	});

	test('올린 파일의 이름은 무엇을 보내는지 알리고, 누른 뒤에만 보낸다', async ({ page }) => {
		const osv = await serveOsv(page, answers);
		await open(page);
		await page.locator('input[type=file]').setInputFiles([fileOf('package.json', libraries)]);
		await expect(folded(page)).toHaveText('아직 등록되지 않은 스택 4개');
		await expect(
			page.getByText('라이브러리 3개의 이름과 버전을 OSV 및 deps.dev에 보냅니다.')
		).toBeVisible();
		await page.waitForLoadState('networkidle');
		expect(osv.sent).toEqual([]);

		await page.getByRole('button', { name: 'OSV에서 확인', exact: true }).click();
		await expect(rowOf(known(page), 'zz-bad').locator('td').nth(4)).toHaveText('2');
		await expect(folded(page)).toHaveText('아직 등록되지 않은 스택 2개');
		await expect(folded(page)).toBeFocused();
		await expect(page.getByRole('button', { name: 'OSV에서 확인', exact: true })).toHaveCount(0);

		// 같은 점검은 새로 고쳐도 다시 묻지 않는다. 새 파일을 넣으면 처음부터다.
		await page.reload();
		await expect(rowOf(known(page), 'zz-bad')).toBeVisible();
		await page.getByRole('link', { name: '새로 점검' }).click();
		await page
			.locator('input[type=file]')
			.setInputFiles([fileOf('package.json', manifest({ 'zz-other': '1.0.0' }))]);
		await expect(folded(page)).toHaveText('아직 등록되지 않은 스택 1개');
		await page.waitForLoadState('networkidle');
		expect(osv.sent.join()).not.toContain('zz-other');
	});

	test('본체의 표로 판정할 수 없는 관련 패키지도 똑같이 확인한다', async ({ page }) => {
		const { version } = find(await load(page, 'npm/react'), isAffected);
		const osv = await serveOsv(page, { published: ['@sveltejs/adapter-static@4.0.1'] });
		await open(page);
		await page
			.locator('input[type=file]')
			.setInputFiles([
				fileOf(
					'package.json',
					manifest({ react: version, '@sveltejs/adapter-static': '4.0.1', 'lodash-es': '<4.0.0' })
				)
			]);
		await expect(folded(page)).toHaveText('아직 등록되지 않은 스택 2개');
		await expect(unknown(page)).toHaveCount(0);
		await expect(page.getByText('라이브러리 1개의 이름과 버전을')).toBeVisible();
		await page.waitForLoadState('networkidle');
		expect(osv.sent).toEqual([]);

		await page.getByRole('button', { name: 'OSV에서 확인', exact: true }).click();
		await expect(rowOf(known(page), '@sveltejs/adapter-static')).toContainText(
			'알려진 취약점 없음'
		);
		await folded(page).click();
		await expect(page.getByRole('dialog').locator('tbody tr')).toHaveText(/lodash-es.*범위만/);
	});

	test('답을 받지 못하면 취약점이 없다고 하지 않고, 다시 시도할 수 있다', async ({ page }) => {
		const osv = await serveOsv(page, answers);
		osv.down = true;
		await serveRepository(page, { 'package.json': libraries });
		await open(page);
		await checkAddress(page, 'github.com/example/shop');
		await expect(page.getByText('OSV에서 확인하지 못한 라이브러리가 3개 있습니다.')).toBeVisible();
		await expect(known(page)).toHaveCount(0);
		await folded(page).click();
		await expect(page.getByRole('dialog').getByText('확인 요청이 실패함')).toHaveCount(3);
		await page.keyboard.press('Escape');

		osv.down = false;
		await page.getByRole('button', { name: '다시 시도' }).click();
		await expect(rowOf(known(page), 'zz-bad').locator('td').nth(4)).toHaveText('2');
		await expect(page.getByText('OSV에서 확인하지 못한')).toHaveCount(0);
	});

	const askButton = (page: Page) => page.getByRole('button', { name: 'OSV에서 확인', exact: true });

	test('공유한 쪽이 확인을 마친 것은 받는 쪽도 열자마자 확인한다', async ({ page }) => {
		const osv = await serveOsv(page, answers);
		await page.goto('/ko/check#v=1&o=npm:zz-bad@1.0.0,npm:zz-good@2.0.0&n=2');
		await expect(rowOf(known(page), 'zz-bad').locator('td').nth(4)).toHaveText('2');
		await expect(rowOf(known(page), 'zz-good')).toContainText('알려진 취약점 없음');
		await expect(page.locator('#unregistered')).toHaveCount(0);
		expect(osv.sent.length).toBeGreaterThan(0);
	});

	for (const [title, hash] of [
		[
			'확인하지 않고 공유한 것은 누른 뒤에만 보낸다',
			'u=npm:zz-bad@1.0.0~unsupported.1.0.0,npm:zz-range@^4.0.0~unsupported&n=2'
		],
		[
			'예전 표기의 링크도 열리고 누른 뒤에만 보낸다',
			'u=npm%3Azz-bad@1.0.0~unsupported.1.0.0,npm%3Azz-range@%5E4.0.0~unsupported&n=2'
		]
	]) {
		test(title, async ({ page }) => {
			const osv = await serveOsv(page, answers);
			await page.goto(`/ko/check#v=1&${hash}`);
			await expect(folded(page)).toHaveText('아직 등록되지 않은 스택 2개');
			await page.waitForLoadState('networkidle');
			expect(osv.sent).toEqual([]);
			await askButton(page).click();
			await expect(rowOf(known(page), 'zz-bad').locator('td').nth(4)).toHaveText('2');
			await expect(folded(page)).toHaveText('아직 등록되지 않은 스택 1개');
		});
	}

	test('섞인 링크는 나눠 지키고, 누른 뒤 다시 공유하면 확인한 것으로 들어간다', async ({
		page
	}) => {
		const osv = await serveOsv(page, answers);
		osv.down = true;
		await page.goto(
			'/ko/check#v=1&o=npm:zz-good@2.0.0&u=npm:zz-bad@1.0.0~unsupported.1.0.0,npm:zz-in-house@3.0.0~unsupported.3.0.0&n=3'
		);
		// 실패해서 다시 시도해도 누르지 않은 것은 나가지 않는다.
		await expect(page.getByText('OSV에서 확인하지 못한 라이브러리가 1개 있습니다.')).toBeVisible();
		osv.down = false;
		await page.getByRole('button', { name: '다시 시도' }).click();
		await expect(rowOf(known(page), 'zz-good')).toBeVisible();
		await expect(page.getByText('라이브러리 2개의 이름과 버전을')).toBeVisible();
		await page.waitForLoadState('networkidle');
		expect(osv.sent.join()).not.toMatch(/zz-bad|zz-in-house/);

		await askButton(page).click();
		await expect(rowOf(known(page), 'zz-bad')).toBeVisible();
		await page.getByRole('button', { name: '공유', exact: true }).click();
		await expect(page.getByRole('dialog').getByText('#v=')).toContainText(
			'#v=1&o=npm:zz-bad@1.0.0,npm:zz-good@2.0.0&u=npm:zz-in-house@3.0.0~unsupported.3.0.0&n=3'
		);
	});

	test('출처나 버전을 바꿔 손댄 링크는 저절로 보내지 않는다', async ({ page }) => {
		const osv = await serveOsv(page, answers);
		await page.goto('/ko/check#v=1&o=docker:zz-bad@1.0.0,npm:zz-good@latest,evil:zz-bad@1.0.0&n=3');
		await expect(folded(page)).toHaveText('아직 등록되지 않은 스택 2개');
		await expect(page.getByText('일부 스택을 읽지 못했습니다.')).toBeVisible();
		await expect(askButton(page)).toHaveCount(0);
		await page.waitForLoadState('networkidle');
		expect(osv.sent).toEqual([]);
	});
});

test.describe('범위로 적힌 버전', () => {
	const stable = (data: PackageData) => data.versions.filter((entry) => !entry.prerelease);
	const pickFiles = (page: Page, ...files: ReturnType<typeof fileOf>[]) =>
		page.locator('input[type=file]').setInputFiles(files);
	const picker = (page: Page, name: string) => page.getByRole('combobox', { name: `${name} 버전` });
	const mark = '최소 버전 기준';

	test('잠금 파일이 없는 저장소는 최소 버전으로 확인하고, 확인 못 함에는 움직이는 태그만 남는다', async ({
		page
	}) => {
		const ranges = {
			'aws-sdk': '^2.1623.0',
			axios: '^1.6.8',
			'body-parser': '^1.20.2',
			cors: '^2.8.5',
			dotenv: '^16.4.5',
			express: '^4.19.2',
			jsonwebtoken: '^9.0.2',
			multer: '^1.4.5-lts.1',
			mysql2: '^3.9.7',
			nodemon: '^3.1.0',
			sequelize: '^6.37.3'
		};
		await serveRepository(page, {
			'backend/package.json': manifest(ranges),
			'docker-compose.yml': 'services:\n  web:\n    image: nginx:latest\n'
		});
		await open(page);
		await checkAddress(page, 'github.com/example/shop');

		await expect(unknown(page).locator('tbody tr')).toHaveCount(1);
		await expect(rowOf(unknown(page), 'nginx')).toContainText('latest는 고정된 버전이 아님');
		await expect(folded(page)).toHaveCount(0);
		await expect(known(page).locator('tbody tr')).toHaveCount(Object.keys(ranges).length);
		for (const [slug, range] of Object.entries(ranges)) {
			const data = await load(page, `npm/${slug}`);
			const { version, vulns } = find(data, (entry) => entry.version === range.slice(1));
			const row = rowOf(known(page), range);
			await expect(row).toContainText(mark);
			await expect(row).toContainText(version);
			await expect(row.locator('td').nth(4)).toHaveText(String(vulns.length));
		}
	});

	test('적힌 범위를 올려 보고, 버전을 고르면 표시가 없어지고, 되돌리면 다시 붙는다', async ({
		page
	}) => {
		const react = await load(page, 'npm/react');
		const versions = stable(react).filter(({ line }) => line === '18');
		const [newest, lowest] = [versions[0].version, versions.at(-1)?.version ?? ''];
		await open(page);
		await pickFiles(page, fileOf('package.json', manifest({ react: '^18.0.0' })));

		const row = rowOf(known(page), 'React');
		await row.getByText(mark, { exact: true }).hover();
		await expect(row.getByRole('tooltip')).toHaveText('^18.0.0');
		await row.getByText(mark, { exact: true }).click();
		await expect(page.getByRole('dialog')).toHaveCount(0);

		const select = picker(page, 'React');
		// 가장 낮은 버전을 그대로 골라도 정해진 버전이다.
		for (const version of [newest, lowest]) {
			await select.selectOption({ label: version, value: version });
			await expect(select).toHaveValue(version);
			await expect(select).toBeFocused();
			await expect(row.locator('.subline').getByText(mark)).toHaveCount(0);
		}
		await select.selectOption({ label: mark });
		await expect(row.locator('.subline').getByText(mark)).toHaveCount(1);
		await expect(select.locator('option:checked')).toHaveText(lowest);
		await expect(page.getByText('확인 못 함으로 옮겼습니다.')).toHaveCount(0);
	});

	test('최소 버전에만 취약점이 없으면 취약점 없음이라고 하지 않는다', async ({ page }) => {
		const data = await load(page, 'npm/graphql');
		const versions = stable(data);
		const { version } = find(
			data,
			(entry) =>
				!entry.prerelease &&
				!entry.vulns.length &&
				versions
					.slice(0, versions.indexOf(entry))
					.some((above) => above.line === entry.line && above.vulns.length > 0)
		);
		await open(page);
		await pickFiles(page, fileOf('package.json', manifest({ graphql: `^${version}` })));
		const row = rowOf(known(page), data.name);
		await expect(row).toContainText('다른 버전에 취약점 있음');
		await expect(row).toContainText(mark);
		await expect(row).not.toContainText('알려진 취약점 없음');
		await expect(page.getByRole('button', { name: /^알려진 취약점 없음/ })).toBeDisabled();

		// 정확히 그 버전이면 없다고 적는다.
		await picker(page, data.name).selectOption({ value: version });
		await expect(row).toContainText('알려진 취약점 없음');
	});

	test('올린 파일의 등록되지 않은 라이브러리는 누른 뒤에만 최소 버전으로 묻고, 공유해도 같다', async ({
		page
	}) => {
		const osv = await serveOsv(page, { published: ['zz-loose@6.0.0', 'zz-cargo@1.0.3'] });
		const next = find(await load(page, 'npm/next'), isAffected);
		await open(page);
		await pickFiles(
			page,
			fileOf('package.json', manifest({ 'zz-loose': '^6.0.0', next: `^${next.version}` })),
			fileOf('Cargo.toml', '[dependencies]\nzz-cargo = "1.0.3"\n')
		);
		await expect(folded(page)).toHaveText('아직 등록되지 않은 스택 2개');
		await page.waitForLoadState('networkidle');
		expect(osv.sent).toEqual([]);
		await page.getByRole('button', { name: 'OSV에서 확인', exact: true }).click();
		await expect(rowOf(known(page), 'zz-loose')).toContainText(mark);
		await expect(rowOf(known(page), 'zz-loose')).toContainText('6.0.0');

		const texts = () =>
			known(page)
				.locator('tbody tr')
				.evaluateAll((rows) =>
					rows.map((row) => [
						row.querySelector('td')?.textContent?.trim(),
						row.textContent?.includes('최소 버전 기준'),
						...[...row.querySelectorAll('td.num')].map((cell) => cell.textContent?.trim())
					])
				);
		const mine = await texts();
		expect(mine.map(([, marked]) => marked)).toEqual([true, true, true]);
		await page.getByRole('button', { name: '공유', exact: true }).click();
		const link = await page.getByRole('dialog').getByText('#v=').innerText();
		const { pathname, hash } = new URL(link);
		await page.goto('about:blank');
		await page.goto(pathname + hash);
		await expect(known(page).locator('tbody tr')).toHaveCount(3);
		expect(await texts()).toEqual(mine);
		await expect(rowOf(known(page), 'next')).toContainText(next.version);
		await expect(page.locator('#unknown')).toHaveCount(0);
	});

	test('이미 공유한 링크의 범위도 최소 버전으로 보여준다', async ({ page }) => {
		const react = await load(page, 'npm/react');
		const lowest = stable(react)
			.filter(({ line }) => line === '18')
			.at(-1);
		await page.goto('/ko/check#v=1&u=react@^18.0.0~range,nginx@latest~floating.latest&n=2');
		const row = rowOf(known(page), 'React');
		await expect(row).toContainText(lowest?.version ?? '');
		await expect(row).toContainText(mark);
		await expect(unknown(page).locator('tbody tr')).toHaveCount(1);
		await expect(rowOf(unknown(page), 'nginx')).toBeVisible();
	});
});

test.describe('결과 표의 너비', () => {
	const NAMES = [
		'@opentelemetry/zz-instrumentation-lambda-extension',
		'@zz-scope/persist-client-experimental'
	];
	const PATHS = [
		'apps/storefront-with-a-long-name/package.json',
		'services/internal/payment-gateway/package.json'
	];

	for (const locale of ['ko', 'en', 'ja']) {
		test(`${locale} 1280px과 1440px에서 모든 열이 보이고, 줄이 늘어도 열이 움직이지 않는다`, async ({
			page
		}) => {
			const next = find(await load(page, 'npm/next'), isAffected);
			const okhttp = find(await load(page, 'maven/okhttp'), isAffected);
			await serveOsv(page, { published: NAMES.map((name) => `${name}@1.0.0`) });
			// 답이 늦게 와서 줄이 나중에 늘어난다.
			const answer = await holdOsv(page);
			await page.clock.install();
			await serveRepository(page, {
				[PATHS[0]]: manifest({
					next: next.version,
					vue: '^3.0.0',
					react: '<19.0.0',
					...Object.fromEntries(NAMES.map((name) => [name, '1.0.0']))
				}),
				[PATHS[1]]: manifest({ next: next.version, react: '<19.0.0' }),
				'mobile/android/app/build.gradle.kts': `dependencies {\n  implementation("com.squareup.okhttp3:okhttp:${okhttp.version}")\n}\n`
			});
			await page.setViewportSize({ width: 1280, height: 900 });
			await page.goto(`/${locale}/check`, { waitUntil: 'networkidle' });
			await page.locator('input[type=url]').fill('github.com/example/shop');
			await passFirstWait(page, () => page.locator('form button[type=submit]').click());

			const tables = page.locator('.table-scroll');
			const rows = tables.first().locator('tbody tr');
			await expect(rows).toHaveCount(3);
			await page.evaluate(() => document.fonts.ready);
			const measure = () =>
				tables.evaluateAll((boxes) =>
					boxes.map((box) => ({
						over: box.scrollWidth - box.clientWidth,
						columns: [...box.querySelectorAll('th')].map((th) => th.getBoundingClientRect().width),
						spilled: [...box.querySelectorAll('th, td')]
							.filter((cell) => cell.scrollWidth > cell.clientWidth + 1)
							.map((cell) => cell.textContent)
					}))
				);
			const before = await measure();
			expect(before.map(({ over, spilled }) => [over, spilled])).toEqual([
				[0, []],
				[0, []]
			]);

			answer();
			await expect(rows).toHaveCount(5);
			expect(await measure()).toEqual(before);

			await page.setViewportSize({ width: 1440, height: 900 });
			expect((await measure()).map(({ over, spilled }) => [over, spilled])).toEqual([
				[0, []],
				[0, []]
			]);
		});
	}

	test('파일이 여럿이면 첫 경로를 다 적고, 나머지는 올려 보면 나온다', async ({ page }) => {
		const { version } = find(await load(page, 'npm/next'), isAffected);
		await serveRepository(
			page,
			Object.fromEntries(PATHS.map((path) => [path, manifest({ next: version })]))
		);
		await open(page);
		await checkAddress(page, 'github.com/example/shop');
		const row = rowOf(known(page), 'next');
		await expect(row).toContainText(PATHS[0]);
		const more = row.getByText('외 1개', { exact: true });
		await more.hover();
		await expect(row.getByRole('tooltip')).toHaveText(PATHS.join(', '));
		// 목록을 보려고 눌러도 줄이 열리지 않는다.
		await more.click();
		await expect(page.getByRole('dialog')).toHaveCount(0);
	});
});

test.describe('점검하지 못할 때', () => {
	test('스크립트가 늦게 와도 그사이 친 주소와 초점이 남는다', async ({ page }) => {
		let release = () => {};
		const held = new Promise<void>((resolve) => (release = resolve));
		await page.route('**/_app/**/*.js', async (route) => {
			await held;
			await route.continue();
		});
		await answerWith(page, 404);
		await page.goto('/ko/check', { waitUntil: 'commit' });
		const field = page.getByRole('textbox', { name: '공개 GitHub 저장소 주소' });
		await field.fill('https://github.com/example/private');
		release();
		await page.waitForLoadState('networkidle');
		await expect(field).toBeFocused();
		await field.press('Enter');
		await expect(page.getByRole('alert')).toContainText('비공개 저장소입니다.');
	});

	test('주소가 틀리면 까닭을 적고 주소 칸으로 돌아간다', async ({ page }) => {
		await answerWith(page, 404);
		await open(page);
		const field = page.getByRole('textbox', { name: '공개 GitHub 저장소 주소' });
		for (const [address, message] of [
			['', '저장소 주소를 입력하세요.'],
			['https://gitlab.com/example/shop', 'GitHub 저장소 주소가 아닙니다.'],
			['https://github.com/example/private', '비공개 저장소입니다.']
		]) {
			await checkAddress(page, address);
			await expect(page.getByRole('alert')).toContainText(message);
			await expect(field).toBeFocused();
			await expect(field).toHaveValue(address);
		}
	});

	test('요청 한도를 넘으면 언제부터 되는지 알린다', async ({ page }) => {
		await answerWith(page, 403, {
			'x-ratelimit-remaining': '0',
			'x-ratelimit-reset': String(Date.parse('2030-01-01T12:34:00') / 1000)
		});
		await open(page);
		await checkAddress(page, 'github.com/example/shop');
		await expect(page.getByRole('alert')).toContainText('12:34 이후에');
	});

	test('데이터를 받지 못한 제품은 판정하지 않고, 다시 시도하면 채운다', async ({ page }) => {
		const { version } = find(await load(page, 'npm/next'), isAffected);
		await open(page);
		await page.route('**/data/npm/next.json', (route) => route.abort());
		await page
			.locator('input[type=file]')
			.setInputFiles([fileOf('package.json', manifest({ next: version }))]);
		await expect(rowOf(unknown(page), 'next')).toContainText('취약점 데이터를 받지 못함');
		await expect(known(page)).toHaveCount(0);

		await page.unroute('**/data/npm/next.json');
		await page.getByRole('button', { name: '다시 시도' }).click();
		await expect(rowOf(known(page), 'next')).toContainText(version);
	});
});

test.describe('직접 추가', () => {
	test('키보드만으로 넣고, 결과를 열고, 지운다', async ({ page }) => {
		const { version } = find(await load(page, 'db/postgresql'), isAffected);
		await open(page);
		await page.getByRole('button', { name: '스택 직접 추가' }).press('Enter');
		const product = page.getByRole('combobox', { name: '스택', exact: true });
		await expect(product).toBeFocused();
		await page.keyboard.type('PostgreSQL');
		await expect(page.getByRole('option', { name: /^PostgreSQL/ })).toBeVisible();
		await page.keyboard.press('Enter');
		await expect(page.getByRole('combobox', { name: '버전', exact: true })).toBeFocused();
		await expect(page.getByRole('option').first()).toBeVisible();
		await page.keyboard.type(version);
		await page.keyboard.press('Enter');
		await page.keyboard.press('Enter');
		await expect(product).toBeFocused();
		await expect(page.getByRole('dialog')).toContainText(`PostgreSQL ${version}`);

		await page.getByRole('button', { name: '결과 보기' }).press('Enter');
		await expect(page.getByRole('heading', { name: '내 스택' })).toBeFocused();
		await expect(rowOf(known(page), 'PostgreSQL')).toBeVisible();

		await page
			.getByRole('button', { name: `PostgreSQL ${version} 삭제` })
			.first()
			.press('Enter');
		await expect(page.getByText('추가한 스택이 없습니다.')).toBeVisible();
		await expect(page.getByRole('button', { name: '스택 추가' })).toBeFocused();
	});

	test('목록에 있는 버전은 두 번 넣지 못한다', async ({ page }) => {
		const { version } = find(await load(page, 'db/postgresql'), isAffected);
		await open(page);
		await page
			.locator('input[type=file]')
			.setInputFiles([fileOf('compose.yaml', `services: {db: {image: "postgres:${version}"}}`)]);
		await page.getByRole('button', { name: '스택 추가' }).click();
		await page.keyboard.type('PostgreSQL');
		await page.keyboard.press('Enter');
		await expect(page.getByRole('option').first()).toBeVisible();
		await page.keyboard.type(version);
		await page.keyboard.press('Enter');
		await page.keyboard.press('Enter');
		await expect(page.getByRole('dialog')).toContainText('이미 목록에 있는 버전입니다.');
	});
});

test.describe('결과에 파일 더하기', () => {
	const pick = (page: Page, ...files: ReturnType<typeof fileOf>[]) =>
		page.locator('input[type=file]').setInputFiles(files);
	const addFiles = async (page: Page, ...files: ReturnType<typeof fileOf>[]) => {
		await page.getByRole('button', { name: '스택 추가' }).click();
		await expect(page.getByRole('dialog').getByRole('button', { name: '파일 선택' })).toBeVisible();
		await pick(page, ...files);
	};
	const lockOf = (versions: Record<string, string>) =>
		JSON.stringify({
			lockfileVersion: 3,
			packages: Object.fromEntries(
				Object.entries(versions).map(([name, version]) => [`node_modules/${name}`, { version }])
			)
		});
	/** 파일을 화면에 끌어다 놓는다. */
	const drop = async (page: Page, name: string, text: string) => {
		const transfer = await page.evaluateHandle(
			([fileName, content]) => {
				const data = new DataTransfer();
				data.items.add(new File([content], fileName));
				return data;
			},
			[name, text]
		);
		await page.dispatchEvent('main', 'dragover', { dataTransfer: transfer });
		await expect(page.getByText('놓으면 스택을 추가합니다')).toBeVisible();
		await page.dispatchEvent('main', 'drop', { dataTransfer: transfer });
	};

	test('같은 버전은 한 줄로 합치고 다른 버전은 나누며, 고른 버전과 직접 넣은 것은 남는다', async ({
		page
	}) => {
		const next = await load(page, 'npm/next');
		const [one, other] = next.versions.filter(isAffected);
		await open(page);
		await pick(page, fileOf('package.json', manifest({ next: one.version, react: '^19.0.0' })));
		const picker = page.getByRole('combobox', { name: 'React 버전' });
		await picker.selectOption({ index: 2 });
		const chosen = await picker.inputValue();

		await addFiles(page, fileOf('package.json', manifest({ next: one.version, vue: '3.0.0' })));
		await expect(page.getByRole('dialog')).toHaveCount(0);
		await expect(page.getByText('파일 1개를 추가했습니다.')).toBeVisible();
		await expect(rowOf(known(page), 'next')).toHaveCount(1);
		await expect(rowOf(known(page), 'next')).toContainText('외 1개');
		await expect(rowOf(known(page), 'Vue')).toContainText('package.json (2)');
		await expect(picker).toHaveValue(chosen);

		// 화면에 끌어다 놓아도 더한다.
		await drop(page, 'package.json', manifest({ next: other.version }));
		await expect(rowOf(known(page), 'next')).toHaveCount(2);
		await expect(rowOf(known(page), other.version)).toContainText('package.json (3)');
		await expect(picker).toHaveValue(chosen);
	});

	test('같은 파일과 읽을 수 없는 파일은 결과를 지우지 않고 알린다', async ({ page }) => {
		const { version } = find(await load(page, 'npm/next'), isAffected);
		const file = fileOf('package.json', manifest({ next: version }));
		await open(page);
		await pick(page, file);
		await expect(rowOf(known(page), 'next')).toBeVisible();

		await addFiles(page, file);
		const dialog = page.getByRole('dialog');
		await expect(dialog.getByRole('alert')).toHaveText('이미 넣은 파일입니다.');
		await pick(page, fileOf('photo.png', 'x'));
		await expect(dialog.getByRole('alert')).toContainText('읽을 수 있는 파일이 없습니다.');
		await pick(page, fileOf('package.json', '{'));
		await expect(dialog.getByRole('alert')).toContainText('형식이 잘못되어 읽지 못했습니다');
		await page.keyboard.press('Escape');

		await drop(page, 'photo.png', 'x');
		await expect(page.getByRole('alert')).toContainText('읽을 수 있는 파일이 없습니다.');
		await expect(known(page).locator('tbody tr')).toHaveCount(1);
		await expect(page.getByText('읽은 파일 1개')).toBeVisible();
	});

	test('잠금 파일을 나중에 더하면 버전이 정해지고, 새로 고친 뒤에도 더할 수 있다', async ({
		page
	}) => {
		const { version } = find(await load(page, 'npm/next'), isAffected);
		const range = fileOf('package.json', manifest({ next: `^${version.split('.')[0]}.0.0` }));
		await open(page);
		await pick(page, range);
		await expect(rowOf(known(page), 'next')).toContainText('최소 버전 기준');
		await addFiles(page, fileOf('package-lock.json', lockOf({ next: version })));
		await expect(rowOf(known(page), 'next')).toContainText(version);
		await expect(known(page)).not.toContainText('최소 버전 기준');
		await expect(known(page).getByRole('combobox')).toHaveCount(0);

		await page.reload();
		await addFiles(page, fileOf('package.json', manifest({ next: version, vue: '3.0.0' })));
		await expect(rowOf(known(page), 'Vue')).toBeVisible();
		await expect(rowOf(known(page), 'next')).toHaveCount(1);
	});

	test('저장소 뒤에 더한 파일의 이름은 누르기 전에 보내지 않고, 공유 링크도 나눠 적는다', async ({
		page
	}) => {
		const osv = await serveOsv(page, {
			published: ['zz-public@1.0.0', 'zz-mine@2.0.0', 'zz-later@3.0.0']
		});
		await serveRepository(page, { 'package.json': manifest({ 'zz-public': '1.0.0' }) });
		await open(page);
		await checkAddress(page, 'github.com/example/shop');
		await expect(rowOf(known(page), 'zz-public')).toBeVisible();

		await addFiles(page, fileOf('package.json', manifest({ 'zz-mine': '2.0.0' })));
		await expect(folded(page)).toHaveText('아직 등록되지 않은 스택 1개');
		await expect(rowOf(known(page), 'zz-public')).toBeVisible();
		await page.waitForLoadState('networkidle');
		expect(osv.sent.join()).not.toContain('zz-mine');
		await page.getByRole('button', { name: '공유', exact: true }).click();
		await expect(page.getByRole('dialog').getByText('#v=')).toContainText(
			'#v=1&o=npm:zz-public@1.0.0&u=npm:zz-mine@2.0.0~unsupported.2.0.0&n=2'
		);
		await page.keyboard.press('Escape');

		await page.getByRole('button', { name: 'OSV에서 확인', exact: true }).click();
		await expect(rowOf(known(page), 'zz-mine')).toBeVisible();

		// 앞서 누른 것은 나중에 더한 파일에 미치지 않는다.
		await addFiles(page, fileOf('package.json', manifest({ 'zz-later': '3.0.0' })));
		await expect(folded(page)).toHaveText('아직 등록되지 않은 스택 1개');
		await page.waitForLoadState('networkidle');
		expect(osv.sent.join()).not.toContain('zz-later');
	});

	test('공유받은 화면에는 파일을 더할 수 없다', async ({ page }) => {
		const { version } = find(await load(page, 'npm/next'), isAffected);
		await page.goto(`/ko/check#v=1&s=next@${version}&n=1`);
		await expect(rowOf(known(page), 'next')).toBeVisible();
		await expect(page.locator('input[type=file]')).toHaveCount(0);
		await expect(page.getByRole('button', { name: '스택 추가' })).toHaveCount(0);
	});
});

test.describe('공유 링크', () => {
	test('받은 사람은 지금의 데이터로 같은 건수를 보고, 저장소와 파일 이름은 링크에 없다', async ({
		page
	}) => {
		const next = await load(page, 'npm/next');
		const { version, vulns } = find(next, isAffected);
		await serveRepository(page, {
			'apps/storefront/package.json': manifest({
				next: version,
				react: '<19.0.0',
				'no-such-library-in-seto': '1.0.0'
			})
		});
		await open(page);
		await checkAddress(page, 'github.com/example/shop');
		await page.getByRole('button', { name: '공유' }).click();
		const link = await page.getByRole('dialog').getByText('#v=').innerText();
		expect(link).toContain(`#v=1&s=next@${version}`);
		expect(link).not.toMatch(/example|shop|storefront|package\.json/);

		const { pathname, hash } = new URL(link);
		await page.goto('about:blank');
		await page.goto(pathname + hash);
		await expect(page.getByRole('heading', { name: '공유받은 점검 결과' })).toBeVisible();
		await expect(rowOf(known(page), 'next').locator('td').nth(4)).toHaveText(String(vulns.length));
		await expect(rowOf(unknown(page), 'React')).toContainText('범위만 적혀 있어');
		await folded(page).click();
		await expect(page.getByRole('dialog').locator('tbody tr')).toHaveText(
			/no-such-library-in-seto/
		);
		await expect(page.getByRole('dialog').getByText('찾은 파일')).toHaveCount(0);
		await page.keyboard.press('Escape');
		await expect(page.getByRole('button', { name: '스택 추가' })).toHaveCount(0);
	});

	test('잘렸거나 모르는 형식이면 읽은 만큼만 보여주거나 읽을 수 없다고 적는다', async ({
		page
	}) => {
		const { version } = find(await load(page, 'npm/next'), isAffected);
		await page.goto(`/ko/check#v=1&s=next@${version},postgresql@1`);
		await expect(page.getByText('일부 스택을 읽지 못했습니다.')).toBeVisible();
		await expect(rowOf(known(page), 'next')).toBeVisible();

		for (const hash of ['#v=9&s=next@1.0.0&n=1', '#v=1&s=%E0%A4%A', '#v=1']) {
			await page.goto('about:blank');
			await page.goto(`/ko/check${hash}`);
			await expect(page.getByRole('alert')).toContainText('링크를 읽을 수 없습니다.');
		}
	});

	test('링크에 든 글은 화면의 태그가 되지 않는다', async ({ page }) => {
		const name = encodeURIComponent('<img src=x onerror=alert(1)>');
		await page.goto(`/ko/check#v=1&s=next@${name},${name}@1&u=npm:${name}@1~unsupported&n=3`);
		await expect(rowOf(unknown(page), 'next')).toContainText('<img src=x onerror=alert(1)>');
		await expect(unknown(page).getByRole('row')).toHaveCount(2);
		await expect(page.locator('img[src="x"]')).toHaveCount(0);
	});
});

test('세 언어의 화면이 있고 사이트맵에 들어 있다', async ({ page }) => {
	const sitemap = await (await page.request.get('/sitemap.xml')).text();
	for (const [locale, title] of [
		['ko', '내 스택 점검'],
		['en', 'Check my stack'],
		['ja', '自分のスタックを点検']
	]) {
		expect(sitemap).toContain(`/${locale}/check<`);
		await page.goto(`/${locale}/check`);
		await expect(page).toHaveTitle(new RegExp(title));
		await expect(page.locator('link[rel=canonical]')).toHaveAttribute(
			'href',
			new RegExp(`/${locale}/check$`)
		);
	}
});
