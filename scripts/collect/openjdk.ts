import { parseOpenjdkAdvisory, type OpenjdkEntry } from '#lib/judge/openjdk.ts';
import { request } from './http.ts';

/**
 * OpenJDK 취약점 공지 전부. 2019년 4월부터 분기마다 나온다(2026년에는 그 사이에도 나왔다).
 * Oracle의 CVE 기록은 계열마다 버전 하나만 적고 그 이하가 해당한다는 말이 없어서, 범위는 이 공지에서 얻는다.
 */

const INDEX_URL = 'https://openjdk.org/groups/vulnerability/advisories/';

export const openjdkAdvisoryUrl = (date: string) => `${INDEX_URL}${date}`;

/** openjdk.org는 이름에 주소가 든 요청을 403으로 거절한다. 여기서는 수집기 이름만 보낸다. */
const page = async (url: string) =>
	(await request(url, { headers: { 'user-agent': 'seto-collector' } })).text();

export async function loadOpenjdkAdvisories(): Promise<OpenjdkEntry[]> {
	const dates = [...(await page(INDEX_URL)).matchAll(/href="(\d{4}-\d{2}-\d{2})"/g)].map(
		([, date]) => date
	);
	if (!dates.length) throw new Error('OpenJDK 공지 목록이 비어 있다');
	const advisories = await Promise.all(
		[...new Set(dates)]
			.sort()
			.map(async (date) => parseOpenjdkAdvisory(await page(openjdkAdvisoryUrl(date)), date))
	);
	return advisories.flat();
}
