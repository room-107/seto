import { describe, expect, it } from 'vitest';
import { readDropped, readPicked } from './files.ts';
import { LIMITS } from './limits.ts';

const file = (name: string, text = '{}') => new File([text], name);

const fileEntry = (fullPath: string, text = '{}') =>
	({
		isFile: true,
		isDirectory: false,
		fullPath,
		file: (done: (file: File) => void) => done(file(fullPath.split('/').at(-1) ?? '', text))
	}) as unknown as FileSystemEntry;

/** 브라우저처럼 목록을 나누어 돌려준다. */
const folder = (fullPath: string, children: FileSystemEntry[]) =>
	({
		isFile: false,
		isDirectory: true,
		fullPath,
		createReader: () => {
			const rest = [...children];
			return {
				readEntries: (done: (entries: FileSystemEntry[]) => void) => done(rest.splice(0, 2))
			};
		}
	}) as unknown as FileSystemEntry;

describe('readPicked', () => {
	it('이름을 모르는 파일도 읽는다', async () => {
		const { files } = await readPicked([file('내 스택.txt', 'django==5.0')]);
		expect(files).toEqual([{ path: '내 스택.txt', text: 'django==5.0' }]);
	});

	it('이름이 같은 파일이 섞이면 어느 쪽 것인지 모르는 잠금 파일을 쓰지 않는다', async () => {
		const loaded = await readPicked([
			file('package.json'),
			file('package.json'),
			file('package-lock.json')
		]);
		expect(loaded.files.map(({ path }) => path)).toEqual(['package.json', 'package.json']);
		expect(loaded).toMatchObject({ mixedNames: true, skipped: 0 });
	});

	it('너무 큰 파일은 열지 않고 수로 남긴다', async () => {
		const huge = {
			name: 'package-lock.json',
			size: LIMITS.fileBytes + 1,
			text: () => Promise.reject(new Error('열면 안 된다'))
		} as unknown as File;
		const loaded = await readPicked([huge, file('package.json')]);
		expect(loaded.files).toHaveLength(1);
		expect(loaded.skipped).toBe(1);
	});
});

describe('readDropped', () => {
	it('폴더를 끝까지 훑고, 설치된 것이 든 폴더와 모르는 파일은 지나친다', async () => {
		const { files } = await readDropped(
			[],
			[
				folder('/shop', [
					fileEntry('/shop/package.json'),
					fileEntry('/shop/README.md'),
					folder('/shop/node_modules', [fileEntry('/shop/node_modules/package.json')]),
					folder('/shop/api', [fileEntry('/shop/api/go.mod', 'module shop')])
				])
			]
		);
		expect(files.map(({ path }) => path).toSorted()).toEqual(['api/go.mod', 'package.json']);
		expect(files.find(({ path }) => path === 'api/go.mod')?.text).toBe('module shop');
	});

	it('폴더가 없으면 고른 파일과 같다', async () => {
		const { files } = await readDropped([file('go.mod', 'module a')], [fileEntry('/go.mod')]);
		expect(files).toEqual([{ path: 'go.mod', text: 'module a' }]);
	});
});
