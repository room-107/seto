import { gunzipSync } from 'node:zlib';
import { request } from './http.ts';

const CURRENT_URL = 'https://epss.empiricalsecurity.com/epss_scores-current.csv.gz';

export type EpssScores = Map<string, { probability: number; percentile: number }>;

/** FIRST EPSS 일별 자료 전체. 줄 형식은 `cve,epss,percentile`이다. */
export async function loadEpss(): Promise<EpssScores> {
	const response = await request(CURRENT_URL);
	const csv = gunzipSync(Buffer.from(await response.arrayBuffer())).toString('utf8');
	const scores: EpssScores = new Map();
	for (const line of csv.split('\n')) {
		if (!line.startsWith('CVE-')) continue;
		const [cve, probability, percentile] = line.split(',');
		scores.set(cve, { probability: Number(probability), percentile: Number(percentile) });
	}
	if (scores.size === 0) throw new Error('EPSS 자료가 비어 있다');
	return scores;
}
