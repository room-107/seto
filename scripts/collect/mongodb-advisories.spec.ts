import { describe, expect, it } from 'vitest';
import { parseMongodbAlerts, parseMongodbChangelog, readAlertRange } from './mongodb-advisories.ts';

const card = (id: string, product: string, versions: string[]) => `<strong>12/08/2026</strong></div>
<div><strong>${id}</strong></div><h4>제목</h4><div>Affects:</div><p><b>${product}</b></p>
<div>Versions:</div><p>${versions.map((text) => `<span>${text}<br/></span>`).join('')}</p>
<a href="https://jira.mongodb.org/browse/SERVER-1">Reference Link</a>`;

describe('readAlertRange', () => {
	it('고친 버전과 마지막 해당 버전을 구별한다', () => {
		expect(readAlertRange('8.0 affects versions prior to 8.0.39')).toEqual({
			introduced: '8.0',
			fixed: '8.0.39'
		});
		expect(readAlertRange('8.3.0 affects 8.3.3 and prior versions')).toEqual({
			introduced: '8.3.0',
			lastAffected: '8.3.3'
		});
		expect(readAlertRange('7.0. affects versions prior to 7.0.16')).toEqual({
			introduced: '7.0',
			fixed: '7.0.16'
		});
	});

	it('계열만 적으면 그 계열 전부로 읽는다', () => {
		expect(readAlertRange('4.2')).toEqual({ introduced: '4.2', before: '4.3' });
		expect(readAlertRange('8.1.0 affects 8.1.* and prior versions')).toEqual({
			introduced: '8.1.0',
			before: '8.2'
		});
		expect(readAlertRange('6.0.3')).toEqual({ introduced: '6.0.3', lastAffected: '6.0.3' });
	});

	it('모르는 글은 읽지 않는다', () => {
		expect(readAlertRange('all supported versions')).toBeUndefined();
	});
});

it('알림 목록에서 서버의 취약점만 읽는다', () => {
	expect(
		parseMongodbAlerts(
			card('CVE-2026-2', 'Ops Manager', ['8.0.0 affects 8.0.29 and prior versions']) +
				card('CVE-2026-1', 'MongoDB Server', ['8.0 affects versions prior to 8.0.39'])
		)
	).toEqual([
		{
			id: 'CVE-2026-1',
			aliases: [],
			url: 'https://jira.mongodb.org/browse/SERVER-1',
			published: '2026-12-08',
			intervals: [{ introduced: '8.0', fixed: '8.0.39' }],
			fixed: []
		}
	]);
});

it('변경 기록에서 이슈마다 고친 버전을 모은다', () => {
	const html = `<h2 id="a">8.0.40 Changelog<a></a></h2><li>SERVER-2 x</li><li>SERVER-1 y</li>
		<h2 id="b">8.0.39 Changelog</h2><li>SERVER-1 z</li><li>SERVER-1 again</li>`;
	expect(parseMongodbChangelog(html)).toEqual(
		new Map([
			['SERVER-2', ['8.0.40']],
			['SERVER-1', ['8.0.40', '8.0.39']]
		])
	);
});
