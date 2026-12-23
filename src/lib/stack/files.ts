import { isForeignDir, selectFiles } from './github.ts';
import { isSupporting, kindOf } from './kinds.ts';
import { LIMITS } from './limits.ts';
import type { InputFile } from './types.ts';

/** 놓은 폴더에서 훑는 파일 수. 이보다 큰 폴더는 앞부분만 본다. */
const MAX_WALKED = 20_000;

export type LoadedFiles = {
	files: InputFile[];
	/** 폴더째 놓았으면 그 이름. 폴더에서 고른 것이 아니면 없다. */
	folder?: string;
	/** 이름이 같은 파일이 섞여 있어 쓰지 않은 잠금 파일이 있다. */
	mixedNames: boolean;
	/** 한도를 넘어 읽지 않은 파일 수. */
	skipped: number;
	/** 폴더가 커서 끝까지 훑지 못했다. */
	truncated: boolean;
};

type Found = { path: string; file: File };

/** 파일을 직접 골랐으면 이름을 모르는 것도 내용을 보고 종류를 정한다. */
export async function readPicked(picked: Iterable<File>): Promise<LoadedFiles> {
	const all = [...picked];
	const names = all.map(({ name }) => name);
	// 이름이 같은 파일은 다른 폴더의 것이다. 어느 잠금 파일이 어느 쪽 것인지 알 수 없어 잠금 파일을 쓰지 않는다.
	const mixed = names.some((name, index) => kindOf(name) && names.indexOf(name) !== index);
	const usable = all.filter(({ name }) => {
		const kind = kindOf(name);
		return !(mixed && kind && isSupporting(kind));
	});
	const files: InputFile[] = [];
	let bytes = 0;
	for (const file of usable) {
		if (files.length >= LIMITS.files) break;
		if (file.size > LIMITS.fileBytes || bytes + file.size > LIMITS.totalBytes) continue;
		bytes += file.size;
		files.push({ path: file.name, text: await file.text() });
	}
	return {
		files,
		mixedNames: usable.length < all.length,
		skipped: usable.length - files.length,
		truncated: false
	};
}

const listOf = (reader: FileSystemDirectoryReader) =>
	new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));

const fileOf = (entry: FileSystemFileEntry) =>
	new Promise<File>((resolve, reject) => entry.file(resolve, reject));

/** 폴더 안의 스택 파일을 찾는다. 이름을 아는 파일만 연다. */
async function walk(roots: FileSystemEntry[]): Promise<{ found: Found[]; truncated: boolean }> {
	const base = roots.length === 1 && roots[0].isDirectory ? `${roots[0].fullPath}/` : '/';
	const pathOf = (entry: FileSystemEntry) =>
		entry.fullPath.startsWith(base) ? entry.fullPath.slice(base.length) : '';
	const found: Found[] = [];
	const queue = [...roots];
	let walked = 0;
	for (let entry = queue.shift(); entry; entry = queue.shift()) {
		if (++walked > MAX_WALKED) return { found, truncated: true };
		const path = pathOf(entry);
		if (entry.isFile && kindOf(path)) {
			found.push({ path, file: await fileOf(entry as FileSystemFileEntry) });
		} else if (entry.isDirectory && !(path && isForeignDir(path))) {
			const reader = (entry as FileSystemDirectoryEntry).createReader();
			// 한 번에 100개까지만 돌려주어 빈 목록이 올 때까지 묻는다.
			for (let batch = await listOf(reader); batch.length; batch = await listOf(reader)) {
				queue.push(...batch);
			}
		}
	}
	return { found, truncated: false };
}

/** 끌어다 놓은 것을 읽는다. 폴더가 하나라도 있으면 entries로 안을 훑고, 아니면 고른 파일과 같다. */
export async function readDropped(plain: File[], entries: FileSystemEntry[]): Promise<LoadedFiles> {
	if (!entries.some(({ isDirectory }) => isDirectory)) return readPicked(plain);

	const { found, truncated } = await walk(entries);
	const byPath = new Map(found.map(({ path, file }) => [path, file]));
	const selection = selectFiles(found.map(({ path, file }) => ({ path, size: file.size })));
	const files = await Promise.all(
		selection.files.map(async ({ path }) => ({
			path,
			text: (await byPath.get(path)?.text()) ?? ''
		}))
	);
	const folder = entries.length === 1 ? entries[0].name : '';
	return { files, folder, mixedNames: false, skipped: selection.skipped, truncated };
}
