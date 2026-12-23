import { readFile } from 'node:fs/promises';
import type { SiteIndex } from '#lib/data/types.ts';
import { byName } from '#lib/view/packages.ts';

/** 수집 스크립트가 쓴 목록을 이름의 알파벳순으로. 빌드할 때만 읽어 화면마다 순서가 같다. */
export async function readSiteIndex(): Promise<SiteIndex> {
	const index = JSON.parse(await readFile('static/data/index.json', 'utf8')) as SiteIndex;
	return { ...index, packages: index.packages.toSorted(byName) };
}
