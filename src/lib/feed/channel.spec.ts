import { describe, expect, it } from 'vitest';
import type { PackageData, PackageSummary, Vulnerability } from '#lib/data/types.ts';
import { ko } from '#lib/i18n/messages/ko.ts';
import { MAX_ITEMS, toChannel } from './channel.ts';
import { toRss } from './rss.ts';

const vulnerability = (id: string, more: Partial<Vulnerability> = {}): Vulnerability => ({
	id,
	sourceId: id,
	aliases: [],
	title: `${id} 제목`,
	severity: 'high',
	published: '2026-01-01',
	intervals: [{ introduced: '1.0.0', fixed: '1.2.3' }],
	links: [],
	...more
});

const summary: PackageSummary = {
	ecosystem: 'npm',
	slug: '@scope/kit',
	name: '@scope/kit',
	role: 'common',
	latest: '2.0.0',
	latestReleased: '2026-01-01',
	latestSeverity: 'none',
	latestCount: 0,
	total: 0,
	stableCount: 1,
	prereleaseCount: 0,
	ids: [],
	related: { count: 0, vulnerabilities: 0 },
	registryUrl: 'https://example.com'
};

const data = (vulnerabilities: Vulnerability[]): PackageData => ({
	ecosystem: 'npm',
	slug: summary.slug,
	name: summary.name,
	versions: [],
	vulnerabilities,
	related: []
});

const channel = (list: Vulnerability[], records = {}) =>
	toChannel(summary, data(list), records, 'ko', ko);

describe('toChannel', () => {
	it('번호, 심각도, 제목, 영향 범위, 패치 버전과 상세로 가는 링크를 담는다', () => {
		const [item] = channel([
			vulnerability('CVE-1', { cvss: { score: 8, version: '3.1' }, unreviewed: true })
		]).items;
		expect(item).toEqual({
			title: '[High] CVE-1: CVE-1 제목',
			link: 'https://seto-no2.pages.dev/ko/%40scope/kit?cve=CVE-1',
			guid: 'seto:@scope/kit:CVE-1',
			date: '2026-01-01',
			paragraphs: [
				'심각도: High, CVSS 8.0',
				'출처 검토 전',
				'@scope/kit에서 영향받는 버전:',
				'1.0.0 이상 1.2.3 미만 (패치 1.2.3)'
			]
		});
	});

	it('처음 본 시각이 적힌 항목이 공개일이 더 늦은 항목보다 위에 온다', () => {
		const { items } = channel(
			[vulnerability('CVE-2', { published: '2026-02-01' }), vulnerability('CVE-1')],
			{ 'CVE-1': { date: '2026-02-03T19:17:00.000Z', guid: 'GHSA-1' } }
		);
		expect(items.map(({ guid }) => guid)).toEqual([
			'seto:@scope/kit:GHSA-1',
			'seto:@scope/kit:CVE-2'
		]);
	});

	it('범위가 많으면 높은 버전 쪽만 남기고, 항목은 최근 것만 담는다', () => {
		const intervals = Array.from({ length: 12 }, (_, major) => ({
			introduced: `${major}.0.0`,
			fixed: `${major}.1.0`
		}));
		const list = Array.from({ length: MAX_ITEMS + 5 }, (_, index) =>
			vulnerability(`CVE-${index}`, { intervals })
		);
		const { items } = channel(list);
		expect(items).toHaveLength(MAX_ITEMS);
		expect(items[0].paragraphs).toContain('11.0.0 이상 11.1.0 미만 (패치 11.1.0)');
		expect(items[0].paragraphs).not.toContain('0.0.0 이상 0.1.0 미만 (패치 0.1.0)');
		expect(items[0].paragraphs.at(-1)).toBe('외 4개');
	});
});

describe('toRss', () => {
	it('꺾쇠와 제어 문자가 든 제목도 문서를 깨지 않는다', () => {
		const xml = toRss(channel([vulnerability('CVE-1', { title: 'a <script> & "b"\u0000\u001b' })]));
		expect(xml).toContain('<title>[High] CVE-1: a &lt;script&gt; &amp; &quot;b&quot;</title>');
		expect(xml).toContain('<pubDate>Thu, 01 Jan 2026 00:00:00 GMT</pubDate>');
	});

	it('공개일을 모르면 날짜를 적지 않고, 취약점이 없어도 피드는 있다', () => {
		expect(toRss(channel([vulnerability('CVE-1', { published: '' })]))).not.toContain('pubDate');
		const empty = toRss(channel([]));
		expect(empty).toContain('<title>@scope/kit 새 취약점 · SETO</title>');
		expect(empty).not.toContain('<item>');
	});
});
