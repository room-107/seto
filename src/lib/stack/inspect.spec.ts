import { describe, expect, it } from 'vitest';
import type { StackCatalog } from './catalog.ts';
import { inspect } from './inspect.ts';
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

const noBom = async () => undefined;

const run = (files: InputFile[], context?: string[]) =>
	inspect(
		{ origin: context ? 'repository' : 'files', files, context, skipped: 0, truncated: false },
		catalog,
		noBom
	);

const manifest: InputFile = {
	path: 'package.json',
	text: '{"name":"shop","dependencies":{"next":"15.0.0"}}'
};

describe('inspect', () => {
	it('읽은 파일과 읽지 못한 파일을 나누고, 저장하는 값에는 파일의 내용을 남기지 않는다', async () => {
		const result = await run([
			{ ...manifest, text: manifest.text.replace('"shop"', '"secret-token"') },
			{ path: 'compose.yaml', text: 'services: [' }
		]);
		const session = 'session' in result ? result.session : undefined;
		expect(session).toMatchObject({ read: ['package.json'], unreadable: ['compose.yaml'] });
		expect(JSON.stringify(session)).not.toContain('secret-token');
	});

	it.each([
		['noFiles', []],
		['noStack', [{ path: 'package.json', text: '{"name":"shop"}' }]],
		['lockOnly', [{ path: 'package-lock.json', text: '{"lockfileVersion":3,"packages":{}}' }]],
		['broken', [{ path: 'package.json', text: '{' }]]
	] as [string, InputFile[]][])('점검할 것이 없으면 까닭이 %s다', async (kind, files) => {
		expect(await run(files)).toMatchObject({ kind });
	});

	it('공개 저장소에서 읽은 것만 묻지 않고 OSV에 보내도 된다고 적는다', async () => {
		const files = [{ path: 'package.json', text: '{"dependencies":{"other":"1.0.0"}}' }];
		const sent = async (origin: 'repository' | 'files') => {
			const result = await inspect({ origin, files, skipped: 0, truncated: false }, catalog, noBom);
			return 'session' in result ? result.session.items.map(({ send }) => send) : [];
		};
		expect(await sent('repository')).toEqual([true]);
		expect(await sent('files')).toEqual([undefined]);
	});

	it('앞뒤 사정을 알려고 함께 읽은 파일의 스택은 세지 않는다', async () => {
		expect(await run([manifest], ['package.json'])).toMatchObject({ kind: 'noStack' });
	});
});
