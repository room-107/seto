import { describe, expect, it } from 'vitest';
import { loadRepository, parseRepositoryAddress, RepositoryError, selectFiles } from './github.ts';
import { LIMITS } from './limits.ts';

const address = (text: string) => {
	const parsed = parseRepositoryAddress(text);
	if (!parsed) throw new Error(text);
	return parsed;
};

describe('parseRepositoryAddress', () => {
	it.each([
		'https://github.com/room/shop',
		'http://www.github.com/room/shop/',
		'github.com/room/shop.git',
		'  https://github.com/room/shop?tab=readme#top ',
		'https://github.com/room/shop/issues/3'
	])('%s', (text) => {
		expect(address(text)).toEqual({ owner: 'room', repository: 'shop', rest: [] });
	});

	it('가지와 폴더를 가리키는 주소', () => {
		expect(address('https://github.com/room/shop/tree/main/apps/%ED%95%9C%EA%B8%80').rest).toEqual([
			'main',
			'apps',
			'한글'
		]);
	});

	it.each([
		'',
		'github.com',
		'https://github.com/room',
		'https://gitlab.com/room/shop',
		'https://github.com.evil.example/room/shop',
		'https://evil.example/github.com/room/shop',
		'https://user:pw@github.com/room/shop',
		'https://github.com:8443/room/shop',
		'javascript:alert(1)//github.com/room/shop',
		'https://github.com/ro%2Fom/shop',
		'https://github.com/room/..%2F..%2Fuser',
		'https://github.com/room/shop/tree/main/%2e%2e%2fx',
		'https://github.com/room/shop/tree/%E0%A4%A',
		'postgres:16'
	])('저장소 주소가 아닌 것 %#: %s', (text) => {
		expect(parseRepositoryAddress(text)).toBeUndefined();
	});
});

const blob = (path: string, size = 100) => ({ path, size });
const paths = (selection: ReturnType<typeof selectFiles>) =>
	selection.files.map(({ path }) => path);

describe('selectFiles', () => {
	it('읽을 줄 아는 파일만, 남의 코드와 시험 자료는 빼고 고른다', () => {
		const entries = [
			'package.json',
			'README.md',
			'node_modules/x/package.json',
			'vendor/y/go.mod',
			'src/testdata/pom.xml',
			'api/Dockerfile'
		].map((path) => blob(path));
		expect(paths(selectFiles(entries))).toEqual(['package.json', 'api/Dockerfile']);
	});

	it('폴더를 가리키면 그 안만 보고, 버전을 정하는 위 폴더의 파일은 곁들여 읽는다', () => {
		const entries = [
			'package.json',
			'pnpm-lock.yaml',
			'compose.yml',
			'apps/web/package.json',
			'apps/admin/package.json'
		].map((path) => blob(path));
		const selection = selectFiles(entries, 'apps/web');
		expect(paths(selection).toSorted()).toEqual([
			'apps/web/package.json',
			'package.json',
			'pnpm-lock.yaml'
		]);
		expect(selection.context).toEqual(['package.json']);
	});

	it('한도를 넘으면 컴포즈와 맨 위 폴더에 가까운 것부터 읽고 나머지 수를 알린다', () => {
		const many = Array.from({ length: 150 }, (_, index) => blob(`packages/p${index}/package.json`));
		const entries = [
			...many,
			blob('package.json'),
			blob('deploy/prod/docker-compose.yml'),
			blob('examples/package.json')
		];
		const selection = selectFiles(entries);
		expect(selection.files).toHaveLength(LIMITS.files);
		expect(paths(selection).slice(0, 2)).toEqual([
			'deploy/prod/docker-compose.yml',
			'package.json'
		]);
		expect(selection.skipped).toBe(entries.length - LIMITS.files);
	});

	it('너무 큰 파일은 읽지 않는다', () => {
		const selection = selectFiles([
			blob('package.json'),
			blob('package-lock.json', LIMITS.fileBytes + 1)
		]);
		expect(paths(selection)).toEqual(['package.json']);
		expect(selection.skipped).toBe(1);
	});
});

type Reply = { status?: number; body?: unknown; headers?: Record<string, string> };

/** 주소마다 정해 둔 답을 주고, 부른 주소를 적어 두는 가짜 fetch. */
function fakeFetch(replies: Record<string, Reply>) {
	const calls: string[] = [];
	const fetcher = ((url: string) => {
		calls.push(url);
		const { status = 200, body = '', headers = {} } = replies[url] ?? { status: 404 };
		return Promise.resolve(
			new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers })
		);
	}) as unknown as typeof fetch;
	return { calls, fetcher };
}

const TREE = 'https://api.github.com/repos/room/shop/git/trees';
const RAW = 'https://raw.githubusercontent.com/room/shop';
const treeOf = (...list: string[]) => ({
	tree: list.map((path) => ({ path, type: 'blob', mode: '100644', size: 10 }))
});

const failure = (replies: Record<string, Reply>, url = 'github.com/room/shop') =>
	loadRepository(address(url), fakeFetch(replies).fetcher).then(
		() => undefined,
		(error: unknown) => (error instanceof RepositoryError ? error : undefined)
	);

describe('loadRepository', () => {
	it('API에는 한 번만 묻고 파일은 raw 주소에서 받는다', async () => {
		const { calls, fetcher } = fakeFetch({
			[`${TREE}/HEAD?recursive=1`]: { body: treeOf('package.json', 'a b/#1/go.mod') },
			[`${RAW}/HEAD/package.json`]: { body: '{}' },
			[`${RAW}/HEAD/a%20b/%231/go.mod`]: { body: 'module x' }
		});
		const result = await loadRepository(address('github.com/room/shop'), fetcher);
		expect(result).toMatchObject({ name: 'room/shop', skipped: 0, truncated: false });
		expect(result.files.map(({ text }) => text)).toEqual(['{}', 'module x']);
		expect(calls.filter((url) => url.startsWith('https://api.'))).toHaveLength(1);
	});

	it('이름에 /가 든 가지를 찾아 폴더와 가른다', async () => {
		const { calls, fetcher } = fakeFetch({
			[`${TREE}/feat%2Fnew?recursive=1`]: { body: treeOf('package.json', 'web/package.json') },
			[`${RAW}/feat/new/package.json`]: { body: '{}' },
			[`${RAW}/feat/new/web/package.json`]: { body: '{}' }
		});
		const result = await loadRepository(address('github.com/room/shop/tree/feat/new/web'), fetcher);
		expect(result.files).toHaveLength(2);
		expect(result.context).toEqual(['package.json']);
		expect(calls[0]).toBe(`${TREE}/feat?recursive=1`);
	});

	it('목록이 잘리면 맨 위 폴더를 한 번 더 묻고 잘렸다고 알린다', async () => {
		const { fetcher } = fakeFetch({
			[`${TREE}/HEAD?recursive=1`]: { body: { ...treeOf('a/go.mod'), truncated: true } },
			[`${TREE}/HEAD`]: { body: treeOf('compose.yml') },
			[`${RAW}/HEAD/a/go.mod`]: { body: 'module a' },
			[`${RAW}/HEAD/compose.yml`]: { body: 'services: {}' }
		});
		const result = await loadRepository(address('github.com/room/shop'), fetcher);
		expect(result.truncated).toBe(true);
		expect(result.files.map(({ path }) => path)).toEqual(['compose.yml', 'a/go.mod']);
	});

	it('없는 저장소와 비공개 저장소는 구별하지 않는다', async () => {
		expect((await failure({}))?.kind).toBe('missing');
		expect((await failure({}, 'github.com/room/shop/tree/none/x'))?.kind).toBe('missing');
	});

	it('요청 한도를 넘으면 풀리는 때를 알린다', async () => {
		const headers = { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1800000000' };
		const error = await failure({ [`${TREE}/HEAD?recursive=1`]: { status: 403, headers } });
		expect(error?.kind).toBe('limit');
		expect(error?.resetAt?.getTime()).toBe(1_800_000_000_000);
	});

	it('읽을 파일이 없거나 빈 저장소', async () => {
		const url = `${TREE}/HEAD?recursive=1`;
		expect((await failure({ [url]: { body: treeOf('README.md') } }))?.kind).toBe('empty');
		expect((await failure({ [url]: { status: 409 } }))?.kind).toBe('empty');
	});

	it('답이 이상하거나 끊기면 네트워크 오류다', async () => {
		const url = `${TREE}/HEAD?recursive=1`;
		expect((await failure({ [url]: { body: '<html>' } }))?.kind).toBe('network');
		expect((await failure({ [url]: { status: 502 } }))?.kind).toBe('network');
		const broken = () => Promise.reject(new TypeError('failed'));
		await expect(loadRepository(address('github.com/room/shop'), broken)).rejects.toMatchObject({
			kind: 'network'
		});
	});

	it('다른 파일을 가리키는 링크는 읽지 않는다', async () => {
		const link = { path: 'package.json', type: 'blob', mode: '120000', size: 5 };
		const error = await failure({
			[`${TREE}/HEAD?recursive=1`]: { body: { tree: [link, null, { path: 3 }] } }
		});
		expect(error?.kind).toBe('empty');
	});
});
