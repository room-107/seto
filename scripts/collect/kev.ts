import type { KnownExploited } from '#lib/data/types.ts';
import { requestJson } from './http.ts';

const FEED_URL = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json';

type Feed = {
	vulnerabilities: { cveID: string; dateAdded: string; knownRansomwareCampaignUse: string }[];
};

export type KevCatalog = Map<string, KnownExploited>;

/** CISA가 실제 공격에 쓰였다고 확인한 취약점 목록. CVE 번호로 찾는다. */
export async function loadKev(): Promise<KevCatalog> {
	const feed = await requestJson<Feed>(FEED_URL);
	if (!feed.vulnerabilities?.length) throw new Error('KEV 목록이 비어 있다');
	return new Map(
		feed.vulnerabilities.map((entry) => [
			entry.cveID,
			{ added: entry.dateAdded, ransomware: entry.knownRansomwareCampaignUse === 'Known' }
		])
	);
}
