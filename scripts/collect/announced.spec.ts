import { describe, expect, it } from 'vitest';
import type { PackageData, Vulnerability } from '#lib/data/types.ts';
import { absentFrom, postLinks } from './announced.ts';

const vulnerability = (id: string, aliases: string[] = []): Vulnerability => ({
	id,
	sourceId: id,
	aliases,
	title: id,
	severity: 'unknown',
	published: '2026-12-01',
	intervals: [],
	links: []
});

describe('absentFrom', () => {
	const data: PackageData = {
		ecosystem: 'db',
		slug: 'nodejs',
		name: 'Node.js',
		versions: [],
		vulnerabilities: [vulnerability('CVE-1'), vulnerability('GHSA-1', ['CVE-2'])],
		related: [{ name: 'module', latestCount: 0, vulnerabilities: [vulnerability('CVE-3')] }]
	};

	it('다른 번호와 선택 모듈까지 보고 표에 없는 번호만 한 번씩 준다', () => {
		expect(absentFrom(['CVE-9', 'CVE-1', 'CVE-2', 'CVE-3', 'CVE-9'], data)).toEqual(['CVE-9']);
	});
});

describe('postLinks', () => {
	it('사이트 주소는 빼고 공지 글만 고른다', () => {
		const feed = `<link>https://nodejs.org/en</link>
			<item><link>https://nodejs.org/en/blog/vulnerability/december-2026</link></item>`;
		expect(postLinks(feed, 'https://nodejs.org/en/blog/vulnerability/')).toEqual([
			'https://nodejs.org/en/blog/vulnerability/december-2026'
		]);
	});
});
