import { describe, expect, it } from 'vitest';
import type { StackCatalog } from './catalog.ts';
import { extend, inspect, sourcesOf, type Inspected, type InputSource } from './inspect.ts';
import { allowSending, librariesToCheck } from './libraries.ts';
import { addByHand, pickVersion } from './session.ts';
import type { InputFile } from './types.ts';

const catalog: StackCatalog = {
	products: [
		{ slug: 'next', name: 'Next.js', ecosystem: 'npm', role: 'frontend', latest: '16.0.0' }
	],
	icons: {},
	names: { npm: { next: 'next' } },
	prefixes: {},
	members: {},
	derived: {}
};

const manifest = (dependencies: Record<string, string>, path = 'package.json'): InputFile => ({
	path,
	text: JSON.stringify({ dependencies })
});
const lock = (versions: Record<string, string>, path = 'package-lock.json'): InputFile => ({
	path,
	text: JSON.stringify({
		lockfileVersion: 3,
		packages: {
			'': { dependencies: Object.fromEntries(Object.keys(versions).map((name) => [name, '*'])) },
			...Object.fromEntries(
				Object.entries(versions).map(([name, version]) => [`node_modules/${name}`, { version }])
			)
		}
	})
});

const picked = (files: InputFile[], more: Partial<InputSource> = {}): InputSource => ({
	origin: 'files',
	files,
	skipped: 0,
	truncated: false,
	...more
});
const repository = (files: InputFile[]) => picked(files, { origin: 'repository', name: 'a/shop' });

const noBom = async () => undefined;
const start = async (source: InputSource): Promise<Inspected> => {
	const found = await inspect(source, catalog, noBom);
	if ('kind' in found) throw new Error(found.kind);
	return found;
};
const add = async (current: Inspected, source: InputSource) => {
	const found = await extend(current, source, catalog, noBom);
	if ('kind' in found) throw new Error(found.kind);
	return found;
};
const kindOf = async (current: Inspected, source: InputSource) => {
	const found = await extend(current, source, catalog, noBom);
	return 'kind' in found ? found.kind : undefined;
};
/** `이름 적힌버전 파일들`. */
const lines = ({ session }: Inspected) =>
	session.items.map(({ name, written, files }) => `${name} ${written} ${files.join('+')}`);

describe('파일 더하기', () => {
	it('같은 버전은 한 줄로 합쳐 파일을 이어 적고, 버전이 다르면 나눈다', async () => {
		const first = await start(picked([manifest({ next: '15.0.0', a: '1.0.0' })]));
		const next = await add(first, picked([manifest({ next: '15.0.0', a: '2.0.0' })]));
		expect(lines(next)).toEqual([
			'next 15.0.0 package.json+package.json (2)',
			'a 1.0.0 package.json',
			'a 2.0.0 package.json (2)'
		]);
		expect(next.session.read).toEqual(['package.json', 'package.json (2)']);
		expect(next.added).toBe(1);
	});

	it('같은 파일은 다시 올려도 더하지 않는다', async () => {
		const first = await start(picked([manifest({ a: '1.0.0' })]));
		expect(await kindOf(first, picked([manifest({ a: '1.0.0' })]))).toBe('same');
		const both = await add(first, picked([manifest({ a: '1.0.0' }), manifest({ b: '1.0.0' }, 'x.txt')]));
		expect(both.session.read).toEqual(['package.json', 'x.txt']);
	});

	it('폴더째 놓은 것은 폴더 이름으로 구분한다', async () => {
		const first = await start(picked([manifest({ a: '1.0.0' })], { folder: 'shop' }));
		const next = await add(first, picked([manifest({ a: '2.0.0' })], { folder: 'admin' }));
		expect(next.session.read).toEqual(['package.json', 'admin/package.json']);
	});

	it('한 번에 고른 이름이 같은 파일도 구분한다', async () => {
		const { session } = await start(picked([manifest({ a: '1.0.0' }), manifest({ a: '2.0.0' })]));
		expect(session.read).toEqual(['package.json', 'package.json (2)']);
		expect(session.items.map(({ files }) => files)).toEqual([
			['package.json'],
			['package.json (2)']
		]);
	});

	it('잠금 파일을 나중에 더하면 범위만 적혀 있던 줄의 버전이 정해진다', async () => {
		const first = await start(picked([manifest({ next: '^15.0.0', a: '^1.0.0' })]));
		expect(first.session.items.map(({ pin }) => pin.kind)).toEqual(['open', 'open']);
		const next = await add(first, picked([lock({ next: '15.1.2', a: '1.4.0' })]));
		expect(lines(next)).toEqual(['next 15.1.2 package.json', 'a 1.4.0 package.json']);
		expect(next.session.items.map(({ pin }) => pin.kind)).toEqual(['version', 'version']);
	});

	it('잠금 파일을 먼저 넣고 package.json을 나중에 더해도 함께 읽는다', async () => {
		const first = await start(picked([lock({ a: '1.4.0' })]));
		expect(lines(first)).toEqual(['a 1.4.0 package-lock.json']);
		expect(lines(await add(first, picked([manifest({ a: '^1.0.0' })])))).toEqual([
			'a 1.4.0 package.json'
		]);
	});

	it('저장소에는 잠금 파일을 기다리던 폴더에 넣는다', async () => {
		const first = await start(
			repository([
				manifest({ a: '^1.0.0' }, 'web/package.json'),
				{ path: 'web/apps/x/package.json', text: '{"dependencies":{"b":"^1.0.0"}}' }
			])
		);
		const next = await add(first, picked([lock({ a: '1.4.0' })]));
		expect(lines(next)).toContain('a 1.4.0 web/package.json');
		expect(next.session.read).toContain('web/package-lock.json');
	});

	it('어느 쪽의 잠금 파일인지 알 수 없으면 쓰지 않고, 함께 올린 것끼리는 섞지 않는다', async () => {
		const first = await start(picked([manifest({ a: '^1.0.0' })]));
		const paired = await add(first, picked([manifest({ a: '^2.0.0' }), lock({ a: '2.3.0' })]));
		expect(lines(paired)).toEqual(['a ^1.0.0 package.json', 'a 2.3.0 package.json (2)']);
		// 하나만 남아 있으니 이번 것은 앞의 것이다.
		expect(lines(await add(paired, picked([lock({ a: '1.9.0' })])))).toEqual([
			'a 1.9.0 package.json',
			'a 2.3.0 package.json (2)'
		]);

		const two = await add(first, picked([manifest({ a: '^2.0.0' })]));
		expect(await kindOf(two, picked([lock({ a: '2.3.0' })]))).toBe('ambiguous');
	});

	it('손으로 넣은 것과 고른 버전은 그대로 남는다', async () => {
		const first = await start(picked([manifest({ next: '^15.0.0', a: '^1.0.0' })]));
		const id = first.session.items[0].id;
		const items = addByHand(pickVersion(first.session.items, [id], '15.0.3'), {
			slug: 'next',
			name: 'Next.js',
			version: '14.0.0'
		}).items;
		const edited = { ...first, session: { ...first.session, items } };
		for (const file of [manifest({ b: '1.0.0' }), lock({ next: '15.1.2', a: '1.4.0' })]) {
			const next = (await add(edited, picked([file]))).session.items;
			expect(next.find(({ picked }) => picked)).toMatchObject({ slug: 'next', picked: '15.0.3' });
			expect(next.filter(({ origin }) => origin === 'hand')).toMatchObject([{ written: '14.0.0' }]);
			expect(new Set(next.map((item) => item.id)).size).toBe(next.length);
		}
	});

	it('보내도 되는 것은 줄마다 지킨다', async () => {
		const sent = ({ session }: Inspected) =>
			librariesToCheck(session.items, new Map()).map(({ name, version }) => `${name} ${version}`);
		const first = await start(repository([manifest({ a: '1.0.0', c: '^3.0.0' })]));
		const next = await add(first, picked([manifest({ a: '1.0.0', inside: '1.0.0', b: '2.0.0' })]));
		expect(sent(next)).toEqual(['a 1.0.0', 'c 3.0.0']);

		// 누른 동의는 그때 있던 것에만 미친다.
		const agreed = {
			...next,
			session: { ...next.session, items: allowSending(next.session.items) }
		};
		const later = await add(agreed, picked([manifest({ inside: '1.0.0', secret: '1.0.0' })]));
		expect(sent(later)).toEqual(['a 1.0.0', 'c 3.0.0', 'inside 1.0.0', 'b 2.0.0']);

		// 저장소의 범위라도 버전은 올린 잠금 파일에서 왔다.
		expect(sent(await add(first, picked([lock({ a: '1.0.0', c: '3.1.0' })])))).not.toContain('c 3.1.0');
	});

	it.each([
		['noFiles', { path: 'photo.png', text: 'x' }],
		['broken', { path: 'package.json', text: '{' }],
		['noStack', { path: 'other/package.json', text: '{"name":"empty"}' }],
		['lockOnly', { path: 'composer.lock', text: '{"packages":[]}' }]
	])('더할 것이 없으면 까닭이 %s다', async (kind, file) => {
		expect(await kindOf(await start(picked([manifest({ a: '1.0.0' })])), picked([file]))).toBe(kind);
	});

	it('한도를 넘은 파일은 읽지 않고 수를 알린다', async () => {
		const first = await start(picked([manifest({ a: '1.0.0' })]));
		expect(await extend(first, picked([], { skipped: 2 }), catalog, noBom)).toEqual({
			kind: 'skipped',
			count: 2
		});
		const many = Array.from({ length: 300 }, (_, index) =>
			manifest({ [`b${index}`]: '1.0.0' }, `d${index}/package.json`)
		);
		const next = await add(first, picked(many, { folder: 'big' }));
		expect([next.session.skippedAdded, next.added]).toEqual([1, 299]);
	});

	it('새로 고쳐 내용이 없어져도 앞의 결과에 더하고, 잠금 파일로 버전을 정한다', async () => {
		const { session } = await start(picked([manifest({ next: '^15.0.0', a: '1.0.0' })]));
		const lost = { session, sources: sourcesOf(session) };
		expect(lines(await add(lost, picked([manifest({ a: '1.0.0', b: '1.0.0' })])))).toEqual([
			'next ^15.0.0 package.json',
			'a 1.0.0 package.json+package.json (2)',
			'b 1.0.0 package.json (2)'
		]);
		expect(lines(await add(lost, picked([lock({ next: '15.1.2', a: '1.0.0' })])))).toEqual([
			'next 15.1.2 package.json',
			'a 1.0.0 package.json+package-lock.json'
		]);
	});
});
