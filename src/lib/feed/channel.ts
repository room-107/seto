import type { PackageData, PackageSummary, Vulnerability } from '#lib/data/types.ts';
import { formatCvss } from '#lib/format.ts';
import type { Locale, Messages } from '#lib/i18n/index.ts';
import { feedUrl, packageUrl } from '#lib/site.ts';
import { SCHEMES } from '#lib/versions/index.ts';
import { describeRanges } from '#lib/view/intervals.ts';
import { identify, type FeedRecord } from './records.ts';
import type { RssChannel, RssItem } from './rss.ts';

/** 피드에 담는 항목 수. 하룻밤에 새로 생기는 것보다 넉넉해야 빠지지 않는다. */
export const MAX_ITEMS = 50;

/** 알림 한 줄에 다 보이지 않을 만큼 긴 제목은 자른다. 설명의 첫 문장이 제목인 출처가 있다. */
const MAX_TITLE = 200;

/** 계열마다 범위가 따로인 취약점은 스무 개가 넘기도 한다. 많이 쓰는 높은 버전 쪽을 남긴다. */
const MAX_RANGES = 8;

function clip(title: string): string {
	return title.length > MAX_TITLE ? `${title.slice(0, MAX_TITLE - 1).trimEnd()}…` : title;
}

function describe(vulnerability: Vulnerability, summary: PackageSummary, m: Messages): string[] {
	const { severity, cvss, kev, unreviewed } = vulnerability;
	const ranges = describeRanges(vulnerability, SCHEMES[summary.ecosystem], m.range).map(
		({ range, patch }) =>
			`${range} (${patch ? `${m.dialog.patch} ${patch}` : m.dialog.noPatch})`
	);
	const name = vulnerability.package ?? summary.packages?.[0] ?? summary.name;
	return [
		`${m.dialog.severity}: ${m.severity[severity]}${cvss ? `, CVSS ${formatCvss(cvss.score)}` : ''}`,
		...(kev ? [m.dialog.kev.title] : []),
		...(unreviewed ? [m.dialog.unreviewed.title] : []),
		...(ranges.length ? [`${m.dialog.affectedVersions(name)}:`] : []),
		...ranges.slice(-MAX_RANGES),
		...(ranges.length > MAX_RANGES ? [m.range.more(ranges.length - MAX_RANGES)] : [])
	];
}

/** 한 패키지의 새 취약점 피드. 버전 표처럼 본체의 취약점만 담고, 최근 것이 맨 위다. */
export function toChannel(
	summary: PackageSummary,
	data: PackageData,
	records: Record<string, FeedRecord>,
	locale: Locale,
	m: Messages
): RssChannel {
	const link = packageUrl(locale, summary.slug);
	const items = data.vulnerabilities
		.map((vulnerability) => ({
			vulnerability,
			...identify(vulnerability, records[vulnerability.id])
		}))
		.sort((a, b) => b.date.localeCompare(a.date))
		.slice(0, MAX_ITEMS)
		.map(({ vulnerability, date, guid }): RssItem => {
			const { id, severity, title } = vulnerability;
			return {
				title: `[${m.severity[severity]}] ${id}: ${clip(title)}`,
				link: `${link}?cve=${encodeURIComponent(id)}`,
				guid: `seto:${summary.slug}:${guid}`,
				date,
				paragraphs: describe(vulnerability, summary, m)
			};
		});
	return {
		title: m.feed.title(summary.name),
		description: data.related.length
			? `${m.feed.description(summary.name)} ${m.feed.baseOnly}`
			: m.feed.description(summary.name),
		link,
		self: feedUrl(locale, summary.slug),
		language: locale,
		items
	};
}
