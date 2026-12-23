import { describe, expect, it } from 'vitest';
import { dottedScheme } from '#lib/versions/dotted.ts';
import { parsePhpChangelog } from './php-advisories.ts';
import { redisSecurityFixes, type RedisRelease } from './redis-advisories.ts';
import { fixedRanges } from './release-fixes.ts';

const scheme = dottedScheme(([major, minor = 0]) => `${major}.${minor}`);

describe('fixedRanges', () => {
	it('계열마다 가장 먼저 고친 버전 이전만 해당한다', () => {
		expect(fixedRanges(['8.4.10', '8.2.13', '8.4.12'], scheme)).toEqual([
			{ introduced: '8.4.0', fixed: '8.4.10' },
			{ introduced: '8.2.0', fixed: '8.2.13' }
		]);
	});

	it('계열의 첫 버전에서 이미 고친 것은 해당하는 버전이 없다', () => {
		expect(fixedRanges(['8.6.0'], scheme)).toEqual([]);
	});
});

describe('redisSecurityFixes', () => {
	const release = (tag_name: string, date: string, ...items: string[]): RedisRelease => ({
		tag_name,
		html_url: `https://example.com/${tag_name}`,
		published_at: `${date}T09:00:00Z`,
		body: ['SECURITY: fixes', '', '### Security fixes', '', ...items, '', '### Bug fixes', '', '- Crash'].join(
			'\r\n'
		)
	});

	it('표기만 다른 같은 수정을 하나로 묶고 가장 먼저 나온 릴리스로 이름 붙인다', () => {
		const fixes = redisSecurityFixes(
			[
				release('8.12.2', '2026-12-08', '- ACL bypass in SORT'),
				release('8.4.6', '2026-08-17', '- (CVE-2026-1234) Numbered', '- #15478 ACL bypass in `SORT`'),
				release('7.2.16', '2026-08-17', '- ACL bypass in `SORT`')
			],
			scheme
		);
		expect(fixes).toEqual([
			expect.objectContaining({ id: 'CVE-2026-1234', text: 'Numbered', fixed: ['8.4.6'] }),
			{
				id: 'redis-8.4.6-2',
				text: 'ACL bypass in `SORT`',
				url: 'https://example.com/8.4.6',
				published: '2026-08-17',
				fixed: ['8.4.6', '7.2.16', '8.12.2']
			}
		]);
	});

	it('선택 모듈의 수정과 시험판의 릴리스 노트는 보지 않는다', () => {
		const candidate = { ...release('8.12-rc1', '2026-10-29', '- Server bug'), prerelease: true };
		expect(
			redisSecurityFixes(
				[
					release(
						'8.10.2',
						'2026-09-17',
						'- TimeSeries: crash',
						'- RedisSearch: crash',
						'- RedisBloom/RedisBloom#1044 Crafted payload',
						'- Out-of-bounds access in TopK heap'
					),
					candidate
				],
				scheme
			)
		).toEqual([]);
	});
});

describe('parsePhpChangelog', () => {
	const section = (version: string, date: string, item: string) =>
		`<section class="version" id="${version}"><h3>Version ${version}</h3>
		<b><time class='releasedate' datetime='${date}'>x</time></b>
		<ul><li>GD: <ul>\n  <li>${item}</li>\n</ul></li></ul></section>`;

	it('번호마다 고친 버전을 모으고 설명만 남긴다', () => {
		const html =
			section('8.5.6', '2026-05-07', 'Fixed bug GH-21468 (Segfault w/ a proxy). (CVE-2026-12184)') +
			section('8.4.21', '2026-05-07', 'Fixed bug GH-21468 (Segfault w/ a proxy). (CVE-2026-12184)') +
			section('8.4.20', '2026-04-09', 'Fixed bug GH-1 (No number).');
		expect(parsePhpChangelog(html, scheme)).toEqual([
			{
				id: 'CVE-2026-12184',
				text: 'Segfault w/ a proxy',
				url: expect.stringContaining('ChangeLog-8.php#8.'),
				published: '2026-05-07',
				fixed: ['8.5.6', '8.4.21']
			}
		]);
	});
});
