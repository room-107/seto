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

const run = (files: InputFile[], context?: string[]) =>
	inspect({ origin: 'files', files, context, skipped: 0, truncated: false }, catalog);

const manifest: InputFile = {
	path: 'package.json',
	text: '{"name":"shop","dependencies":{"next":"15.0.0"}}'
};

describe('inspect', () => {
	it('읽은 파일과 읽지 못한 파일을 나누고 파일의 내용은 남기지 않는다', () => {
		const result = run([
			{ ...manifest, text: manifest.text.replace('"shop"', '"secret-token"') },
			{ path: 'compose.yaml', text: 'services: [' }
		]);
		expect(result).toMatchObject({ read: ['package.json'], unreadable: ['compose.yaml'] });
		expect(JSON.stringify(result)).not.toContain('secret-token');
	});

	it.each([
		['noFiles', []],
		['noStack', [{ path: 'package.json', text: '{"name":"shop"}' }]],
		['lockOnly', [{ path: 'package-lock.json', text: '{"lockfileVersion":3,"packages":{}}' }]],
		['broken', [{ path: 'package.json', text: '{' }]]
	] as [string, InputFile[]][])('점검할 것이 없으면 까닭이 %s다', (kind, files) => {
		expect(run(files)).toMatchObject({ kind });
	});

	it('앞뒤 사정을 알려고 함께 읽은 파일의 스택은 세지 않는다', () => {
		expect(run([manifest], ['package.json'])).toMatchObject({ kind: 'noStack' });
	});
});
