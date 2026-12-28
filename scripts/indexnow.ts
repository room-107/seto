/**
 * 배포된 사이트맵의 주소를 IndexNow로 네이버와 Bing에 알린다. 배포한 뒤에 돌린다.
 *   node scripts/indexnow.ts                  사이트맵의 주소 전부
 *   node scripts/indexnow.ts --since HEAD~1   그 커밋 뒤로 보이는 값이 바뀐 주소만
 * 구글은 IndexNow를 받지 않는다. 구글은 Search Console에 제출한 사이트맵을 읽는다.
 */
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import type { SiteIndex } from '#lib/data/types.ts';
import { INDEXNOW_KEY, SITE_ORIGIN } from '#lib/site.ts';
import { changedUrls } from './indexnow/changed.ts';

/** 한 번에 보낼 수 있는 주소는 1만 개까지다. */
const MAX_URLS = 10_000;
const INDEX_FILE = 'static/data/index.json';
const ENDPOINTS = ['https://searchadvisor.naver.com/indexnow', 'https://api.indexnow.org/indexnow'];

/** 커밋에 들어 있는 목록. 1MB가 넘어 기본 버퍼로는 잘린다. */
const readIndexAt = (ref: string) =>
	JSON.parse(
		execFileSync('git', ['show', `${ref}:${INDEX_FILE}`], {
			encoding: 'utf8',
			maxBuffer: 64 * 1024 * 1024
		})
	) as SiteIndex;

const at = process.argv.indexOf('--since');
const since = at < 0 ? undefined : process.argv[at + 1];
if (at >= 0 && !since) throw new Error('--since 뒤에 비교할 커밋을 적는다');

const keyLocation = `${SITE_ORIGIN}/${INDEXNOW_KEY}.txt`;
const served = await fetch(keyLocation);
if (!served.ok || (await served.text()).trim() !== INDEXNOW_KEY) {
	throw new Error(`키 파일이 배포돼 있지 않다: ${keyLocation} (${served.status})`);
}

const sitemap = await (await fetch(`${SITE_ORIGIN}/sitemap.xml`)).text();
const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
if (listed.length === 0) throw new Error('사이트맵에 주소가 없다');
const urls = since
	? changedUrls(
			listed,
			readIndexAt(since),
			JSON.parse(await readFile(INDEX_FILE, 'utf8')) as SiteIndex
		)
	: listed;
if (urls.length === 0) {
	console.log('보이는 값이 바뀐 주소가 없어 보내지 않는다');
	process.exit(0);
}
if (urls.length > MAX_URLS) throw new Error(`주소가 ${MAX_URLS}개를 넘는다: ${urls.length}`);

const body = JSON.stringify({
	host: new URL(SITE_ORIGIN).host,
	key: INDEXNOW_KEY,
	keyLocation,
	urlList: urls
});

let failed = false;
for (const endpoint of ENDPOINTS) {
	const response = await fetch(endpoint, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json; charset=utf-8' },
		body
	});
	// 200은 받음, 202는 받았고 키를 확인하는 중이라는 뜻이다.
	const ok = response.status === 200 || response.status === 202;
	failed ||= !ok;
	console.log(`${endpoint}: ${response.status} ${ok ? `주소 ${urls.length}개를 보냈다` : await response.text()}`);
}
if (failed) process.exitCode = 1;
