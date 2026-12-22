import { readFile } from 'node:fs/promises';
import type { SiteIndex } from '#lib/data/types.ts';

/** 수집 스크립트가 쓴 목록. 빌드할 때만 읽는다. */
export async function readSiteIndex(): Promise<SiteIndex> {
	return JSON.parse(await readFile('static/data/index.json', 'utf8')) as SiteIndex;
}
