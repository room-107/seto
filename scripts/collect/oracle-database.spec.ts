import { describe, expect, it } from 'vitest';
import { inInterval } from '#lib/judge/affected.ts';
import { dottedScheme } from '#lib/versions/dotted.ts';
import { oracleDatabaseRanges, oracleReleases, readOracleDatabaseRows } from './oracle-database.ts';

const scheme = dottedScheme(([major]) => String(major));

describe('Oracle Database Server CPU/CSPU', () => {
	it('헤더가 다단이어도 Server 표의 영향 버전만 읽는다', () => {
		const html = `
			<h4 id="AppendixDB">Oracle Database Products Risk Matrices</h4>
			<h4 id="AppendixDB">Oracle Database Server Risk Matrix</h4>
			<table><tr><th>CVE ID</th><th>Component</th><th colspan="2">CVSS</th>
				<th>Supported Versions Affected</th><th>Notes</th></tr>
			<tr><th>Base Score</th><th>Attack Vector</th></tr>
			<tr><td>CVE-2026-91563</td><td>Oracle OLAP</td><td>7.1</td><td>Network</td>
				<td>19.3-19.32, 21.3-21.23, 23.4.0-23.26.3</td><td>&nbsp;</td></tr></table>
			<h4>Oracle Autonomous Database Risk Matrix</h4>
			<table><tr><td>CVE-2099-10001</td><td>23.26.4</td></tr></table>
		`;
		const rows = readOracleDatabaseRows(html);
		expect(rows).toEqual([
			{ id: 'CVE-2026-91563', versions: ['19.3-19.32', '21.3-21.23', '23.4.0-23.26.3'] }
		]);
		const ranges = oracleDatabaseRanges(rows[0].versions, scheme);
		expect(ranges.some((range) => inInterval('23.26.3', range, scheme))).toBe(true);
		expect(ranges.some((range) => inInterval('23.26.4', range, scheme))).toBe(false);
	});

	it('확인된 RU와 날짜가 명시된 최신 RU만 사용한다', () => {
		const releases = oracleReleases([
			{ cycle: '19', latest: '19.33', latestReleaseDate: '2026-10-20', eol: '2029-12-31' },
			{ cycle: '21', latest: '21.24', eol: '2027-07-31' },
			{ cycle: '18', latest: '18.14', latestReleaseDate: '2021-04-20', eol: '2021-06-30' }
		], '2026-12-23');
		expect(releases).toContainEqual({ version: '19.33', released: '2026-10-20' });
		expect(releases.some(({ version }) => ['18.14', '21.24', '19.31'].includes(version))).toBe(false);
	});
});
