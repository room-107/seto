import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { searchNvd } from './nvd.ts';

/**
 * 최근에 공개된 CVE 번호와 참고 링크. NVD에서 날짜 범위로 한꺼번에 받는다.
 * 출처가 아직 검토하지 않은 취약점을 찾을 후보로만 쓴다(unreviewed.ts).
 */

export type RecentCve = { id: string; urls: string[] };

/** 출처는 보통 몇 주 안에 검토를 마친다. 그보다 넉넉하게 본다. NVD는 한 번에 120일까지 준다. */
const WINDOW_DAYS = 90;
const DAY_MS = 86_400_000;

/** 일부만 다시 수집할 때마다 몇 분씩 받지 않도록 잠깐 보관한다. */
const CACHE_FILE = path.join(import.meta.dirname, '../../.cache/collect/recent-cves.json');
const CACHE_MS = 6 * 3_600_000;

type Cache = { fetchedAt: string; cves: RecentCve[] };

async function readCache(): Promise<RecentCve[] | undefined> {
	try {
		const cache = JSON.parse(await readFile(CACHE_FILE, 'utf8')) as Cache;
		return Date.now() - Date.parse(cache.fetchedAt) < CACHE_MS ? cache.cves : undefined;
	} catch {
		return undefined;
	}
}

async function fetchRecent(): Promise<RecentCve[]> {
	const cached = await readCache();
	if (cached) return cached;
	const end = new Date();
	const start = new Date(end.getTime() - WINDOW_DAYS * DAY_MS);
	const found = await searchNvd(
		{ pubStartDate: start.toISOString(), pubEndDate: end.toISOString() },
		(cve) => ({
			id: cve.id,
			rejected: cve.vulnStatus === 'Rejected',
			urls: (cve.references ?? []).map((reference) => reference.url)
		})
	);
	const cves = found.filter((cve) => !cve.rejected).map(({ id, urls }) => ({ id, urls }));
	console.log(`최근 ${WINDOW_DAYS}일에 공개된 CVE ${cves.length}건`);
	await mkdir(path.dirname(CACHE_FILE), { recursive: true });
	const cache: Cache = { fetchedAt: end.toISOString(), cves };
	await writeFile(CACHE_FILE, JSON.stringify(cache));
	return cves;
}

let loading: Promise<RecentCve[]> | undefined;

/** 실행마다 한 번만 받는다. */
export function loadRecentCves(): Promise<RecentCve[]> {
	loading ??= fetchRecent();
	return loading;
}
