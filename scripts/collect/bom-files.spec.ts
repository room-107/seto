import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readBom, type BomFile, type ManagedVersion } from '#lib/stack/bom.ts';
import { encodeBoms, updateBoms } from './bom-files.ts';

const contents = (entries: Record<string, string | ManagedVersion>) =>
	new Map(
		Object.entries(entries).map(([name, value]) => [
			name,
			typeof value === 'string' ? { version: value } : value
		])
	);

describe('encodeBoms', () => {
	it('버전마다의 내용이 되살아나고, 같이 움직이는 것은 한 줄로 줄어든다', () => {
		const boms = {
			'3.5.0': contents({ 'a:one': '1', 'a:two': '1', 'b:gone': '4' }),
			'3.5.1': contents({ 'a:one': '1', 'a:two': '1', 'b:new': '7' }),
			'3.5.10': contents({
				'a:one': '2',
				'a:two': '2',
				'b:new': { version: '7', property: 'new.version', imported: 'same' }
			})
		};
		const file = encodeBoms(
			new Map(
				Object.entries(boms).map(([version, managed]) => [version, { managed, unresolved: 0 }])
			)
		);
		expect(file.versions).toEqual(['3.5.10', '3.5.1', '3.5.0']);
		expect(file.groups.a).toEqual([{ artifacts: ['one', 'two'], runs: [['2', 1], ['1', 2]] }]);
		for (const [version, expected] of Object.entries(boms)) {
			expect(readBom(file, version)).toEqual(expected);
		}
		expect(readBom(file, '3.5.2')).toBeUndefined();
	});
});

describe('updateBoms', () => {
	let dir: string;
	beforeEach(async () => {
		dir = await mkdtemp(path.join(tmpdir(), 'boms-'));
	});
	afterEach(() => rm(dir, { recursive: true, force: true }));

	const read = async (line: string) =>
		JSON.parse(await readFile(path.join(dir, `${line}.json`), 'utf8')) as BomFile;
	const answer = (version: string, unresolved: string[] = []) => ({
		managed: contents({ 'a:lib': version }),
		unresolved
	});

	it('두 번째부터 새 버전만 받고, 계열마다 파일을 나눈다', async () => {
		const resolve = vi.fn(async (version: string) => answer(version));
		await updateBoms(dir, ['3.5.0', '3.4.0'], resolve);
		expect((await readdir(dir)).toSorted()).toEqual(['3.4.json', '3.5.json']);

		resolve.mockClear();
		const { added } = await updateBoms(dir, ['3.5.1', '3.5.0', '3.4.0'], resolve);
		expect(added).toEqual(['3.5.1']);
		expect(resolve.mock.calls).toEqual([['3.5.1']]);
		expect((await read('3.5')).versions).toEqual(['3.5.1', '3.5.0']);
	});

	it('받지 못한 버전은 넣지 않고 지난 결과를 그대로 둔다', async () => {
		await updateBoms(dir, ['3.5.0'], async (version) => answer(version));
		const before = await read('3.5');
		const { failed } = await updateBoms(dir, ['3.5.1', '3.5.0'], async () => {
			throw new Error('503');
		});
		expect(failed).toEqual([['3.5.1', '503']]);
		expect(await read('3.5')).toEqual(before);
	});

	it('풀지 못한 것이 남은 버전은 수를 적고 다음에 다시 받는다', async () => {
		const first = await updateBoms(dir, ['3.5.0'], async (version) => answer(version, ['a:x']));
		expect(first.incomplete).toEqual([['3.5.0', 1]]);
		expect((await read('3.5')).unresolved).toEqual({ '3.5.0': 1 });

		const second = await updateBoms(dir, ['3.5.0'], async (version) => answer(version));
		expect(second).toEqual({ added: [], failed: [], incomplete: [] });
		expect((await read('3.5')).unresolved).toBeUndefined();
	});
});
