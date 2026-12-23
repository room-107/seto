import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { LIMITS } from './limits.ts';
import { getShare, postShare, shareIds, type Database } from './share-api.ts';
import { isShareId, isStorable } from './share-text.ts';

const ORIGIN = 'https://seto.example';
const STACK = 'v=1&s=next@15.1.2,postgresql@16.1&o=npm:%40scope/a@1.0.0&u=redis@7.2~series.7.2&n=4';

/** D1과 같은 SQLite에 실제 마이그레이션으로 만든 표. */
function openDatabase() {
	const sqlite = new DatabaseSync(':memory:');
	sqlite.exec(readFileSync('migrations/0001_shares.sql', 'utf8'));
	const prepare = (sql: string, values: string[] = []) => ({
		bind: (...next: string[]) => prepare(sql, next),
		first: async () => sqlite.prepare(sql).get(...values) ?? null,
		all: () => sqlite.prepare(sql).all(...values)
	});
	const database: Database = {
		prepare,
		batch: async (statements) =>
			(statements as ReturnType<typeof prepare>[]).map((each) => ({ results: each.all() }))
	};
	const rows = () => sqlite.prepare('SELECT * FROM shares').all();
	const insert = (id: string, stack: string) =>
		sqlite.prepare('INSERT INTO shares (id, stack) VALUES (?, ?)').run(id, stack);
	return { database, rows, insert };
}

const broken: Database = {
	prepare: () => {
		throw new Error('D1');
	},
	batch: () => Promise.reject(new Error('D1'))
};

const post = (body: string, headers: Record<string, string> = { origin: ORIGIN }) =>
	new Request(`${ORIGIN}/api/share`, { method: 'POST', body, headers });

let store: ReturnType<typeof openDatabase>;
beforeEach(() => {
	store = openDatabase();
});

const share = async (stack: string): Promise<string> =>
	(await (await postShare(post(stack), store.database)).json()).id;

describe('짧은 링크 API', () => {
	it('저장한 스택을 번호로 그대로 돌려준다', async () => {
		const id = await share(STACK);
		expect(isShareId(id)).toBe(true);
		const response = await getShare(id, store.database);
		expect(await response.json()).toEqual({ stack: STACK });
		expect(response.headers.get('content-type')).toContain('application/json');
		expect(response.headers.get('cache-control')).toContain('immutable');
		expect(response.headers.get('x-robots-tag')).toBe('noindex');
	});

	it('같은 내용은 같은 번호로 한 번만 저장하고, 글과 날짜만 둔다', async () => {
		const id = await share(STACK);
		expect(await share(STACK)).toBe(id);
		expect(store.rows()).toEqual([
			{ id, stack: STACK, created_on: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) }
		]);
	});

	it('다른 내용이 번호를 먼저 쓰고 있으면 다음 번호를 쓰고, 둘 다 제 내용을 돌려준다', async () => {
		const [first, second] = await shareIds(STACK);
		const other = 'v=1&s=redis@7.2.0&n=1';
		store.insert(first, other);
		expect(await share(STACK)).toBe(second);
		expect(await share(STACK)).toBe(second);
		expect(await (await getShare(first, store.database)).json()).toEqual({ stack: other });
		expect(await (await getShare(second, store.database)).json()).toEqual({ stack: STACK });
	});

	it.each([
		['다른 사이트', post(STACK, { origin: 'https://other.example' }), 403],
		['Origin이 없는 요청', post(STACK, {}), 403],
		['빈 본문', post(''), 400],
		['아무 글', post('hello'), 400],
		['한도를 넘는 본문', post(`v=1&s=a@${'1'.repeat(LIMITS.linkLength)}&n=1`), 413]
	])('%s는 저장하지 않는다', async (_, request, status) => {
		const response = await postShare(request, store.database);
		expect(response.status).toBe(status);
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(store.rows()).toEqual([]);
	});

	it('없는 번호와 번호가 아닌 것은 404다', async () => {
		for (const id of ['zzzzzzzz', 'short', "x' OR 1=1", '../stack']) {
			expect((await getShare(id, store.database)).status).toBe(404);
		}
	});

	it('저장소가 고장 나면 503이라, 화면이 긴 링크로 되돌아간다', async () => {
		expect((await postShare(post(STACK), broken)).status).toBe(503);
		expect((await getShare('zzzzzzzz', broken)).status).toBe(503);
	});
});

describe('저장해도 되는 글', () => {
	it.each([
		STACK,
		'v=1&u=npm:a@%5E1.0.0%20%7C%7C%20%7E2~range&n=1',
		'v=1&u=pypi:django@%3E%3D4%2C%3C5~unsupported&n=1'
	])('공유가 만드는 글은 받는다 %#', (text) => {
		expect(isStorable(text)).toBe(true);
	});

	it.each([
		['모르는 판', 'v=2&s=next@1.0.0&n=1'],
		['개수가 다르다', 'v=1&s=next@1.0.0&n=2'],
		['개수가 없다', 'v=1&s=next@1.0.0,react@1.0.0'],
		['항목이 없다', 'v=1&n=0'],
		['모르는 칸에 글을 숨겼다', 'v=1&s=next@1.0.0&n=1&memo=hello'],
		['까닭 뒤에 글을 숨겼다', 'v=1&u=redis@7~series~hello&n=1'],
		['읽을 수 없는 항목이 섞였다', 'v=1&s=next@1.0.0,hello&n=1'],
		['순서가 다르다', 's=next@1.0.0&v=1&n=1'],
		['태그', 'v=1&s=<img src=x>@1&n=1'],
		['퍼센트로 적은 태그', `v=1&s=next@${encodeURIComponent('<img src=x onerror=alert(1)>')}&n=1`],
		['한글', `v=1&s=next@${encodeURIComponent('안녕')}&n=1`],
		['항목이 한도보다 많다', `v=1&s=${Array.from({ length: 501 }, (_, i) => `a${i}@1`)}&n=501`]
	])('%s', (_, text) => {
		expect(isStorable(text)).toBe(false);
	});
});
