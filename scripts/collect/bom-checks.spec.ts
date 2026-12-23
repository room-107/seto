import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Vulnerability } from '#lib/data/types.ts';
import { readBomChecks, type BomChecksFile, type BomDetails } from '#lib/stack/bom-checks.ts';
import { libraryKey, type Library, type LibraryCheck } from '#lib/stack/libraries.ts';
import { encodeBoms } from './bom-files.ts';
import { updateBomChecks } from './bom-checks.ts';

const vulnerability = (id: string, more: Partial<Vulnerability> = {}): Vulnerability => ({
	id,
	sourceId: id,
	aliases: [],
	title: `${id} title`,
	summary: `${id} summary`,
	severity: 'high',
	published: '2026-01-01',
	intervals: [{ fixed: '2' }],
	links: [],
	...more
});

const affected = (ids: string[], more: object = {}): LibraryCheck => ({
	status: 'affected',
	vulnerabilities: ids.map((id) => vulnerability(id)),
	...more
});

const keyOf = (name: string, version: string) => libraryKey({ source: 'maven', name, version });

describe('updateBomChecks', () => {
	let dir: string;
	/** `이름@버전`마다의 답. 없으면 취약점이 없다. */
	let answers: Record<string, LibraryCheck>;
	let asked: string[];

	beforeEach(async () => {
		dir = await mkdtemp(path.join(tmpdir(), 'bom-checks-'));
		answers = {};
		asked = [];
		const contents = (version: string) => ({
			managed: new Map([
				['a:one', { version }],
				['a:two', { version }],
				['b:one', { version: '7' }]
			]),
			unresolved: 0
		});
		for (const [line, boms] of [
			['3.4', { '3.4.0': contents('1') }],
			['3.5', { '3.5.0': contents('1'), '3.5.1': contents('2') }]
		] as const) {
			const file = encodeBoms(new Map(Object.entries(boms)));
			await writeFile(path.join(dir, `${line}.json`), JSON.stringify(file));
		}
	});
	afterEach(() => rm(dir, { recursive: true, force: true }));

	const update = () =>
		updateBomChecks(
			dir,
			{ names: {}, members: {} },
			(found) => found,
			async (libraries: Library[]) =>
				new Map(
					libraries.map((library) => {
						const name = `${library.name}@${library.version}`;
						asked.push(name);
						return [libraryKey(library), answers[name] ?? { status: 'clean' }];
					})
				),
			0
		);

	const readFiles = async () => {
		const names = (await readdir(path.join(dir, 'checks'), { recursive: true })).toSorted();
		return Object.fromEntries(
			await Promise.all(
				names
					.filter((name) => name.endsWith('.json'))
					.map(async (name) => [name, await readFile(path.join(dir, 'checks', name), 'utf8')])
			)
		) as Record<string, string>;
	};

	const readLine = async (line: string) => {
		const files = await readFiles();
		return readBomChecks(
			JSON.parse(files[`${line}.json`]) as BomChecksFile,
			JSON.parse(files['vulnerabilities.json'])
		);
	};

	it('여러 버전에 같은 것은 한 번만 묻고, 계열마다의 답이 되살아난다', async () => {
		answers = { 'a:one@1': affected(['CVE-1'], { safe: '1.5' }), 'b:one@7': { status: 'unlisted' } };
		expect(await update()).toEqual({ checked: 5, kept: 0, failed: 0 });
		expect(asked.toSorted()).toEqual(['a:one@1', 'a:one@2', 'a:two@1', 'a:two@2', 'b:one@7']);

		const checks = await readLine('3.5');
		expect(checks.get(keyOf('a:one', '1'))).toMatchObject({ status: 'affected', safe: '1.5' });
		expect(checks.get(keyOf('a:one', '2'))).toEqual({ status: 'clean' });
		expect(checks.get(keyOf('b:one', '7'))).toEqual({ status: 'unlisted' });
		expect((await readLine('3.4')).has(keyOf('a:one', '2'))).toBe(false);
	});

	it('상세 글은 목록에 넣지 않고 그룹마다의 파일에 한 번만 둔다', async () => {
		answers = { 'a:one@1': affected(['CVE-1']), 'a:one@2': affected(['CVE-1']) };
		await update();
		const files = await readFiles();
		expect(Object.keys(files)).toEqual(['3.4.json', '3.5.json', 'details/a.json', 'vulnerabilities.json']);
		expect(files['vulnerabilities.json']).not.toContain('CVE-1 summary');
		const details = JSON.parse(files['details/a.json']) as BomDetails;
		expect(details).toEqual({ 'a:one': { 'CVE-1': { summary: 'CVE-1 summary' } } });

		answers = {};
		await update();
		expect(Object.keys(await readFiles())).not.toContain('details/a.json');
	});

	it('묶음을 함께 옮길 버전까지 물어 둔다', async () => {
		answers = {
			'a:one@1': affected(['CVE-1'], { safe: '1.5' }),
			'a:two@1': affected(['CVE-2'], { safe: '1.4' })
		};
		await update();
		expect((await readLine('3.4')).get(keyOf('a:two', '1.5'))).toEqual({ status: 'clean' });
	});

	it('답이 같으면 순서가 달라도 파일이 그대로다', async () => {
		answers = { 'a:one@1': affected(['CVE-2', 'CVE-1']), 'b:one@7': affected(['CVE-3']) };
		await update();
		const before = await readFiles();
		answers = { 'b:one@7': affected(['CVE-3']), 'a:one@1': affected(['CVE-2', 'CVE-1']) };
		await update();
		expect(await readFiles()).toEqual(before);
	});

	it('답을 받지 못하면 지난 결과를 두고, 지난 결과도 없으면 확인하지 못한 것으로 적는다', async () => {
		answers = {
			'a:one@1': affected(['CVE-1'], { safe: '1.5' }),
			'a:two@1': { status: 'failed' }
		};
		expect(await update()).toMatchObject({ kept: 0, failed: 1 });
		expect((await readLine('3.4')).get(keyOf('a:two', '1'))).toEqual({ status: 'failed' });
		const before = await readFiles();

		answers = {
			'a:one@1': { status: 'failed' },
			'a:two@1': { status: 'failed' },
			'b:one@7': { status: 'failed' }
		};
		expect(await update()).toMatchObject({ kept: 2, failed: 1 });
		expect(await readFiles()).toEqual(before);
	});

	it('권장 버전만 확인하지 못하면, 걸린 취약점이 그대로일 때만 지난 권장 버전을 쓴다', async () => {
		answers = { 'a:one@1': affected(['CVE-1'], { safe: '1.5' }) };
		await update();
		answers = { 'a:one@1': affected(['CVE-1'], { unsettled: true }) };
		await update();
		expect((await readLine('3.4')).get(keyOf('a:one', '1'))).toMatchObject({ safe: '1.5' });

		answers = { 'a:one@1': affected(['CVE-1', 'CVE-9'], { unsettled: true }) };
		await update();
		const check = (await readLine('3.4')).get(keyOf('a:one', '1'));
		expect(check).not.toHaveProperty('safe');
		expect(check?.status === 'affected' && check.vulnerabilities.map(({ id }) => id)).toEqual([
			'CVE-1',
			'CVE-9'
		]);
	});
});

describe('readBomChecks', () => {
	it('목록에 없는 번호가 있으면 건수를 줄이지 않고 확인하지 못한 것으로 둔다', () => {
		const file: BomChecksFile = {
			clean: {},
			unlisted: {},
			failed: {},
			affected: { 'a:one': { '1': { ids: ['CVE-1', 'CVE-2'] } } }
		};
		const checks = readBomChecks(file, { 'a:one': [vulnerability('CVE-1')] });
		expect(checks.get(keyOf('a:one', '1'))).toEqual({ status: 'failed' });
	});
});
