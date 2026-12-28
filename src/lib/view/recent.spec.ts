import { describe, expect, it } from 'vitest';
import type { PackageData, Vulnerability } from '#lib/data/types.ts';
import { MAX_RECENT, recentVulnerabilities } from './recent.ts';

const vulnerability = (id: string, published: string): Vulnerability => ({
	id,
	sourceId: id,
	aliases: [],
	title: `${id} title`,
	severity: 'high',
	published,
	intervals: [],
	links: []
});

const data = (vulnerabilities: Vulnerability[]): PackageData => ({
	ecosystem: 'npm',
	slug: 'kit',
	name: 'kit',
	versions: [],
	vulnerabilities,
	related: [{ name: 'plugin', latestCount: 0, vulnerabilities: [vulnerability('CVE-9', '2026-09-09')] }]
});

describe('recentVulnerabilities', () => {
	it('본체의 취약점을 최근에 공개된 것부터 정해진 건수까지 고른다', () => {
		const list = [1, 4, 2, 6, 3, 5, 7].map((day) => vulnerability(`CVE-${day}`, `2026-01-0${day}`));
		const picked = recentVulnerabilities(data(list));
		expect(picked).toHaveLength(MAX_RECENT);
		expect(picked.map(({ id }) => id)).toEqual(['CVE-7', 'CVE-6', 'CVE-5', 'CVE-4', 'CVE-3']);
	});

	it('보이는 값과 제목이 번역문인지만 담는다', () => {
		const translated = {
			...vulnerability('CVE-1', '2026-01-01'),
			title: '제목',
			original: { title: 'title' }
		};
		expect(recentVulnerabilities(data([translated, vulnerability('CVE-2', '2025-01-01')]))).toEqual([
			{ id: 'CVE-1', title: '제목', severity: 'high', published: '2026-01-01', translated: true },
			{ id: 'CVE-2', title: 'CVE-2 title', severity: 'high', published: '2025-01-01', translated: false }
		]);
	});
});
