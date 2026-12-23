import type { Vulnerability } from '#lib/data/types.ts';

/**
 * 구독 항목의 날짜와 고유 번호 가운데 취약점 정보만으로 알 수 없는 것. 적지 않은 값은 공개일과 표시 번호다.
 *
 * Slack은 마지막으로 본 항목보다 날짜가 늦은 것만 가져온다. 취약점은 공개되고 며칠 뒤에 출처에 등록되는
 * 일이 많아서, 공개일을 그대로 쓰면 새 항목이 옛 항목으로 보여 알림이 가지 않는다.
 */
export type FeedRecord = { date?: string; guid?: string };

/** 패키지 주소 이름마다, 취약점 번호마다의 기록. 수집할 때 쓰고 빌드할 때 읽는다. */
export type FeedRecords = Record<string, Record<string, FeedRecord>>;

export const FEED_RECORDS_FILE = 'feed-dates.json';

/**
 * 이보다 오래전에 공개된 취약점은 처음 보여도 새 소식으로 다루지 않는다.
 * 출처를 더하거나 패키지를 묶으면 몇 년 전 취약점이 한꺼번에 들어온다.
 */
const NEWS_DAYS = 90;

const DAY = 24 * 60 * 60 * 1000;

type Named = Pick<Vulnerability, 'id' | 'sourceId' | 'aliases' | 'published'>;

export function identify(
	vulnerability: Pick<Vulnerability, 'id' | 'published'>,
	record: FeedRecord | undefined
): { date: string; guid: string } {
	return {
		date: record?.date ?? vulnerability.published,
		guid: record?.guid ?? vulnerability.id
	};
}

/**
 * 이번 수집에서 달라진 것을 반영한 한 패키지의 기록.
 * - 처음 보는 취약점은 지금 시각을 날짜로 적는다.
 * - 전부터 있던 취약점은 출처가 번호(GHSA에서 CVE로)나 공개일을 바꿔도 처음 내보낸 값을 지킨다.
 * 지난 수집이 없는 패키지는 구독한 사람도 없으므로 공개일을 그대로 둔다.
 */
export function updateRecords(
	previous: readonly Named[] | undefined,
	records: Record<string, FeedRecord>,
	next: readonly Named[],
	now: string
): Record<string, FeedRecord> {
	if (!previous) return {};
	const known = new Map(
		previous.flatMap((vulnerability) =>
			[vulnerability.id, vulnerability.sourceId, ...vulnerability.aliases].map(
				(name) => [name, vulnerability] as const
			)
		)
	);
	const updated: Record<string, FeedRecord> = {};
	for (const vulnerability of next) {
		const before = [vulnerability.id, vulnerability.sourceId, ...vulnerability.aliases]
			.map((name) => known.get(name))
			.find((found) => found !== undefined);
		const recent = Date.parse(now) - Date.parse(vulnerability.published) < NEWS_DAYS * DAY;
		const { date, guid } = before
			? identify(before, records[before.id])
			: { date: recent ? now : vulnerability.published, guid: vulnerability.id };
		const record: FeedRecord = {
			...(date && date !== vulnerability.published ? { date } : {}),
			...(guid !== vulnerability.id ? { guid } : {})
		};
		if (Object.keys(record).length) updated[vulnerability.id] = record;
	}
	return updated;
}
