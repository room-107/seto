import { describe, expect, it } from 'vitest';
import { dottedScheme } from '#lib/versions/dotted.ts';
import type { CveRecord } from './cve-list.ts';
import {
	isTomcatAffected,
	parseTomcatAdvisories,
	tomcatRanges,
	tomcatRecordRanges,
	unassessedLines
} from './tomcat-advisories.ts';

/** https://tomcat.apache.org/security-9.html 에서 뽑은 모양. */
const page = `
<h3 id="Fixed_in_Apache_Tomcat_9.0.125">Fixed in Apache Tomcat 9.0.125</h3><div class="text">
<p><strong>Important: TLS-mode cluster accepts messages</strong> <a href="x">CVE-2026-140028</a></p>
<p>Affects: 9.0.124</p>
<p><strong>Important: HTTP/2 streams</strong> <a href="x">CVE-2026-137918</a></p>
<p>Affects: 9.0.0.M14 to 9.0.124</p>
<p><strong>Low: The fix for <a>CVE-2026-25854</a> was incomplete</strong> <a>CVE-2026-117517</a></p>
<p>The fix for CVE-2026-25854 did not cover every case.</p>
<p>Affects: 9.0.116 to 9.0.123</p>
</div><h3 id="Fixed_in_Apache_Tomcat_9.0.5">Fixed in Apache Tomcat 9.0.5</h3><div class="text">
<p><strong>Important: Two at once</strong> <a>CVE-2018-1304</a> <a>CVE-2018-1305</a></p>
<p>Affects: 9.0.0.M1 to 9.0.4</p>
<p><strong>Important: Heartbleed</strong> <a>CVE-2014-0160</a></p>
<p>Affects: OpenSSL 1.0.1-1.0.1f, tcnative 1.1.24-1.1.29</p>
<p><strong>Low: CORS filter has insecure defaults</strong> <a>CVE-2018-8014</a></p>
</div><h3 id="Not_a_vulnerability_in_Tomcat">Not a vulnerability in Tomcat</h3><div class="text">
<p><strong>Critical: Remote code execution via log4j</strong> <a>CVE-2021-44228</a></p>
<p>Affects: 9.0.0.M1 to 9.0.999</p></div>`;

describe('parseTomcatAdvisories', () => {
	const advisories = parseTomcatAdvisories(page, 'https://tomcat.apache.org/security-9.html');

	it('Tomcat의 항목만 읽고 다른 제품의 취약점은 뺀다', () => {
		expect(advisories.map(({ id }) => id)).toEqual([
			'CVE-2026-140028',
			'CVE-2026-137918',
			'CVE-2026-117517',
			'CVE-2018-1304',
			'CVE-2018-1305',
			'CVE-2018-8014'
		]);
		expect(advisories[0].url).toBe(
			'https://tomcat.apache.org/security-9.html#Fixed_in_Apache_Tomcat_9.0.125'
		);
	});

	it('제목과 본문에서 언급만 한 번호는 그 항목의 번호로 읽지 않는다', () => {
		expect(advisories.some(({ id }) => id === 'CVE-2026-25854')).toBe(false);
	});

	it('해당 버전을 적지 않은 항목은 앞 항목의 버전을 받지 않는다', () => {
		expect(advisories.at(-1)).toMatchObject({ id: 'CVE-2018-8014', affects: undefined });
	});
});

describe('tomcatRecordRanges', () => {
	const record = {
		cveMetadata: { cveId: 'CVE-2026-55957', state: 'PUBLISHED' },
		containers: {
			cna: {
				affected: [
					{ product: 'Apache Tomcat Native', versions: [{ version: '1.3.0', status: 'affected' }] },
					{
						product: 'Apache Tomcat',
						versions: [
							{ version: '9.0.0.M1', lessThanOrEqual: '9.0.100', status: 'affected' },
							{ version: '8.5.0', lessThanOrEqual: '8.5.100', status: 'affected' },
							{ version: '8.0.0.RC1 to 8.0.52', status: 'affected' },
							{ version: '7.0.0', lessThan: '7.0.5', status: 'affected' },
							{ version: '0', lessThan: '7.0.0', status: 'unknown' },
							{ version: 'older versions', status: 'affected' },
							{ version: '9.x before 9.0.0.M12', status: 'affected' }
						]
					}
				]
			}
		}
	} as unknown as CveRecord;

	it('지원이 끝난 계열까지 Tomcat의 범위만 읽는다', () => {
		const affected = (version: string) =>
			isTomcatAffected(version, { ranges: tomcatRecordRanges(record), gaps: [], reviewed: [] }, dottedScheme());
		expect(['9.0.100', '8.5.100', '8.0.52', '7.0.4'].map(affected)).toEqual([true, true, true, true]);
		expect(['9.0.101', '8.0.53', '7.0.5', '6.0.1', '1.3.0'].some(affected)).toBe(false);
	});
});

describe('isTomcatAffected', () => {
	it('Apache가 말하지 않은 지원 종료 계열만 GitHub의 범위로 채운다', () => {
		const ranges = [
			{ introduced: '7.0.0', lastAffected: '7.0.99' },
			{ introduced: '9.0.0', lastAffected: '9.0.30' }
		];
		const gaps = unassessedLines(ranges, ['7.0', '8.0', '8.5']);
		expect(gaps).toEqual(['8.0', '8.5']);
		const advisory = { ranges, gaps, reviewed: [{ fixed: '11.0.1' }] };
		const affected = (version: string) => isTomcatAffected(version, advisory, dottedScheme());
		expect(['7.0.99', '8.0.53', '9.0.30'].every(affected)).toBe(true);
		expect(['7.0.100', '9.0.31', '11.0.0'].some(affected)).toBe(false);
	});
});

describe('tomcatRanges', () => {
	it('공지에 쓰인 표기를 모두 읽는다', () => {
		expect(tomcatRanges('9.0.124')).toEqual([{ introduced: '9.0.124', lastAffected: '9.0.124' }]);
		expect(tomcatRanges('8.0.0.RC1-8.0.36, 8.5.0 to 8.5.4')).toEqual([
			{ introduced: '8.0.0', lastAffected: '8.0.36' },
			{ introduced: '8.5.0', lastAffected: '8.5.4' }
		]);
		expect(tomcatRanges('7.0.0-7.0.x')).toEqual([{ introduced: '7.0.0', before: '7.1' }]);
		expect(tomcatRanges('9.0.89 to 9.0.120 Users who removed the examples are not affected.')).toEqual([
			{ introduced: '9.0.89', lastAffected: '9.0.120' }
		]);
	});

	it('시험판에서 고쳐진 취약점은 정식 버전에 걸지 않는다', () => {
		expect(tomcatRanges('10.1.0-M1 to 10.1.0-M16')).toEqual([]);
		expect(tomcatRanges('9.0.0.M9')).toEqual([]);
		expect(tomcatRanges('10.0.27 to 10.1.0-M16')).toEqual([
			{ introduced: '10.0.27', before: '10.1.0' }
		]);
	});

	it('읽을 수 없는 표기는 해당 없음으로 넘기지 않고 멈춘다', () => {
		expect(() => tomcatRanges('see the description')).toThrow();
		expect(() => tomcatRanges('9.0.1, unknown')).toThrow();
		expect(() => tomcatRanges('9.0.1beta')).toThrow();
	});
});
