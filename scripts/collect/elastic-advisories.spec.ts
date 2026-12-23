import { describe, expect, it } from 'vitest';
import { parseElasticFeed, readElasticPost } from './elastic-advisories.ts';

/** https://discuss.elastic.co 의 공지에서 뽑은 모양. */
const post = (title: string, html: string) =>
	readElasticPost({ title, url: 'https://discuss.elastic.co/t/1', published: '2026-12-01', html });

const modern = (affected: string, resolved: string) => `
<p><strong>Affected Versions:</strong></p>${affected}
<p><strong>Affected Configurations:</strong></p><p>All versions</p>
<p><strong>Solutions and Mitigations:</strong></p><p>The issue is resolved in versions ${resolved}.</p>
<p><strong>Severity:</strong> CVSSv3.1: Medium ( 5.4 )<br><strong>CVE ID:</strong> CVE-2026-1000</p>`;

const ranges = (title: string, html: string) => post(title, html).map(({ intervals }) => intervals);

describe('readElasticPost', () => {
	it('계열마다 나눠 적은 범위를 읽는다', () => {
		expect(
			post(
				'Elasticsearch 8.19.22, 9.4.7, 9.5.3 Security Update (ESA-2026-w7vv-vg5v)',
				modern(
					`<p>Elasticsearch / SQL</p><ul><li>8.x: All versions from 8.13.3 up to and including 8.19.21</li>
					<li>9.x:<ul><li>All versions from 9.0.0 up to and including 9.4.6</li>
					<li>All versions from 9.5.0 up to and including 9.5.2</li></ul></li></ul>
					<p>Users on the 7.x release line are not affected.</p>`,
					'8.19.22, 9.4.7 and 9.5.3'
				)
			)
		).toEqual([
			{
				id: 'CVE-2026-1000',
				aliases: ['ESA-2026-w7vv-vg5v'],
				url: 'https://discuss.elastic.co/t/1',
				published: '2026-12-01',
				intervals: [
					{ introduced: '8.13.3', lastAffected: '8.19.21' },
					{ introduced: '9.0.0', lastAffected: '9.4.6' },
					{ introduced: '9.5.0', lastAffected: '9.5.2' }
				],
				fixed: ['8.19.22', '9.4.7', '9.5.3']
			}
		]);
	});

	it('계열 전부나 상한만 적은 줄은 그 계열 안에서 읽는다', () => {
		expect(
			ranges(
				'Elasticsearch Security Update',
				modern(
					'<p>7.x: All versions</p><p>8.x: All versions up to and including 8.18.1</p><p>9.0.x: All versions up to but not including 9.0.2</p>',
					'8.18.2, 9.0.2'
				)
			)
		).toEqual([
			[
				{ introduced: '7.0.0', before: '8.0.0' },
				{ introduced: '8.0.0', lastAffected: '8.18.1' },
				{ introduced: '9.0.0', fixed: '9.0.2' }
			]
		]);
	});

	it('한 계열만 더 일찍 고쳤다는 덧붙임으로 넓은 범위를 나눈다', () => {
		expect(
			ranges(
				'Uncontrolled Recursion in Elasticsearch Leading to Denial of Service',
				modern(
					'<p>9.x:</p><p>All versions from 9.0.0 up to and including 9.4.2</p><p>The 9.3 release line is affected up to and including 9.3.5</p>',
					'9.3.6, and 9.4.3'
				)
			)
		).toEqual([
			[
				{ introduced: '9.0.0', lastAffected: '9.3.5' },
				{ introduced: '9.4.0', lastAffected: '9.4.2' }
			]
		]);
	});

	it('같은 글의 다른 제품이 적은 범위는 섞지 않는다', () => {
		const both = `<p>Elasticsearch / Bundled JDK</p><p>9.x: All versions from 9.5.0 up to and including 9.5.6</p>
			<p>Logstash / Bundled JDK</p><p>9.x: All versions from 9.0.0 up to and including 9.5.6</p>
			<p>Elastic Cloud Enterprise / Bundled Elasticsearch system deployments</p>
			<p>4.x: All versions from 4.0.0 up to and including 4.2.1</p>`;
		expect(ranges('Elasticsearch, Logstash 9.5.7 Security Update', modern(both, '9.5.7'))).toEqual([
			[{ introduced: '9.5.0', lastAffected: '9.5.6' }]
		]);
		const only = '<p>9.x: All versions from 9.0.0 up to and including 9.5.6</p>';
		expect(ranges('Kibana 9.5.7 Security Update', modern(only, '9.5.7'))).toEqual([]);
		expect(ranges('Synthetics Recorder 1.4.15 Security Update', modern(only, '1.4.15'))).toEqual([]);
	});

	it('여러 취약점을 이어 적은 옛 글을 나눠 읽는다', () => {
		const html = `<p>Kibana XSS issue (ESA-2018-14)</p><p>Affected Versions</p>
			<p>Versions after 5.3.0 and before 6.4.1 or 5.6.12</p><p>CVE ID: CVE-2018-3830</p>
			<p>Elasticsearch information disclosure ( ESA-2018-15)</p><p>Affected Versions</p>
			<p>Elasticsearch version before 6.4.1 or 5.6.12</p>
			<p>Solutions and Mitigations</p><p>Users should upgrade to Elasticsearch version 6.4.1 or 5.6.12.</p>
			<p>CVE ID: CVE-2018-3831</p>`;
		const [statement, ...rest] = post('Elastic Stack 6.4.1 and 5.6.12 security update', html);
		expect(rest).toEqual([]);
		expect(statement).toMatchObject({
			id: 'CVE-2018-3831',
			intervals: [{ fixed: '5.6.12' }, { introduced: '6.0.0', fixed: '6.4.1' }]
		});
	});

	it('끝이 해당하는지 모호하면 고친 버전을 보고 가린다', () => {
		const html = (resolved: string) =>
			modern('<p>Elasticsearch versions from 8.0.0 up to 8.13.0</p>', resolved);
		expect(ranges('Elasticsearch 8.13.0', html('8.13.0'))).toEqual([
			[{ introduced: '8.0.0', fixed: '8.13.0' }]
		]);
		expect(ranges('Elasticsearch 8.13.1', html('8.13.1'))).toEqual([
			[{ introduced: '8.0.0', lastAffected: '8.13.0' }]
		]);
	});

	it('글로 덧붙인 조건이 남으면 읽지 못한 것으로 둔다', () => {
		const [statement] = post(
			'Elasticsearch 8.2.1 Security Update',
			modern('<p>Elasticsearch 7.9.2 and later may be affected when Java 15 is used</p>', '8.2.1')
		);
		expect(statement.intervals).toEqual([]);
		expect(statement.unread).toContain('may be affected');
	});
});

it('피드에서 글의 제목과 주소, 날짜를 읽는다', () => {
	expect(
		parseElasticFeed(`<channel><title>x</title><item><title>Kibana &amp; X</title>
			<description><![CDATA[ <p>본문</p> ]]></description>
			<link>https://discuss.elastic.co/t/a/1</link><pubDate>Tue, 22 Dec 2026 22:54:02 +0000</pubDate></item></channel>`)
	).toEqual([
		{
			title: 'Kibana & X',
			url: 'https://discuss.elastic.co/t/a/1',
			published: '2026-12-22',
			html: '<p>본문</p>'
		}
	]);
});
