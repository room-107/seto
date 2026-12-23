import { describe, expect, it } from 'vitest';
import { expandVector, isOpenjdkAffected, parseOpenjdkAdvisory } from './openjdk.ts';

const HEAD =
	'<tr><th></th><th></th><th></th><th colspan="6">Affects ...</th></tr><tr><th nowrap="nowrap">CVE ID</th><th nowrap="nowrap">Component</th>';
const row = (id: string, component: string, score: string, marks: string) =>
	`<tr><td nowrap="nowrap"><a href="https://nvd.nist.gov/vuln/detail/${id}">${id}</a></td><td nowrap="nowrap">${component}</td><td>${score}</td>${[
		...marks
	]
		.map((mark) => `<td>${mark === '*' ? '&#8226;' : ''}</td>`)
		.join('')}</tr>`;

/** 2026-11-17 공지의 일부. JavaFX 표가 뒤에 따로 있다. */
const NOVEMBER_2026 = `<p>The following vulnerabilities in OpenJDK source code were fixed
in this release. The affected versions are 27.0.1.0.3, 25.0.5.0.3, 21.0.13.0.3,
17.0.21.0.3, 11.0.33, 8u512, and earlier. We recommend that you upgrade as soon as
possible.</p><h2 id="risk-matrix">OpenJDK Risk matrix</h2><table class="risk-matrix" summary="Risk matrix">${HEAD}<th><a href="https://www.first.org/cvss/">CVSSv3.1</a><br />Vector</th><th>8</th><th>11</th><th>17</th><th>21</th><th>25</th><th>27</th></tr>${row(
	'CVE-2026-114938',
	'hotspot/<br />compiler',
	'8.1<br />NHNNUHHH',
	'  ****'
)}${row('CVE-2026-114939', 'security-libs/<br />org.ietf.jgss', '7.4<br />NHNNUHHN', '******')}</table><h2 id="jfx-risk-matrix">OpenJFX Risk matrix</h2><table class="risk-matrix" summary="Risk matrix">${HEAD}<th><a href="https://www.first.org/cvss/">CVSSv3.1</a><br />Vector</th><th>21</th><th>25</th><th>27</th></tr>${row(
	'CVE-2026-86144',
	'javafx/<br />web',
	'7.5<br />NHNRUHHH',
	'***'
)}</table>`;

/** 2021-10-19 공지의 일부. 표에는 17이 있는데 머리말에는 17이 없다. */
const OCTOBER_2021 = `<p>The affected versions are 16.0.2, 15.0.4, 13.0.8, 11.0.12,
8u302, 7u311, and earlier.</p><h2 id="risk-matrix">OpenJDK Risk matrix</h2><table>${HEAD}<th><a href="https://www.first.org/cvss/">CVSSv3.1</a><br />Vector</th><th>7</th><th>8</th><th>11</th><th>13</th><th>15</th><th>17</th></tr>${row(
	'CVE-2021-35567',
	'security-libs/<br />java.security',
	'6.8<br />NLLRCHNN',
	' *****'
)}</table>`;

describe('parseOpenjdkAdvisory', () => {
	const entries = parseOpenjdkAdvisory(NOVEMBER_2026, '2026-11-17');

	it('점이 있는 계열과 그 계열의 상한을 읽는다', () => {
		expect(entries[0]).toEqual({
			id: 'CVE-2026-114938',
			date: '2026-11-17',
			cvss: { score: 8.1, version: '3.1', vector: 'CVSS:3.1/AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:H' },
			affected: [
				{ line: '17', lastAffected: '17.0.21.0.3' },
				{ line: '21', lastAffected: '21.0.13.0.3' },
				{ line: '25', lastAffected: '25.0.5.0.3' },
				{ line: '27', lastAffected: '27.0.1.0.3' }
			]
		});
		expect(entries[1].affected.map(({ line }) => line)).toEqual(['8', '11', '17', '21', '25', '27']);
	});

	it('OpenJFX 표의 취약점은 읽지 않는다', () => {
		expect(entries.map(({ id }) => id)).toEqual(['CVE-2026-114938', 'CVE-2026-114939']);
	});

	it('형식이 바뀌면 빈 목록 대신 오류를 낸다', () => {
		expect(() => parseOpenjdkAdvisory('<html></html>', '2026-11-17')).toThrow();
	});
});

describe('isOpenjdkAffected', () => {
	const [compiler, kerberos] = parseOpenjdkAdvisory(NOVEMBER_2026, '2026-11-17');
	const at = (version: string, released: string) => ({ version, released });

	it('상한까지 해당하고 다음 버전에서 고쳐진다', () => {
		expect(isOpenjdkAffected(at('17.0.21+9', '2026-10-22'), compiler)).toBe(true);
		expect(isOpenjdkAffected(at('17.0.21.1+2', '2026-11-18'), compiler)).toBe(false);
		expect(isOpenjdkAffected(at('8u512-b09', '2026-11-04'), kerberos)).toBe(true);
		expect(isOpenjdkAffected(at('8u514-b01', '2026-11-19'), kerberos)).toBe(false);
	});

	it('점이 없는 계열은 해당하지 않는다', () => {
		expect(isOpenjdkAffected(at('11.0.33+10', '2026-11-04'), compiler)).toBe(false);
	});

	it('공지 뒤에 나왔어도 상한 이하면 해당한다 (CVE-2026-91403)', () => {
		const entry = {
			id: 'CVE-2026-91403',
			date: '2026-10-21',
			affected: [{ line: '17', lastAffected: '17.0.21' }]
		};
		expect(isOpenjdkAffected(at('17.0.21+9', '2026-10-22'), entry)).toBe(true);
	});

	it('상한보다 높아도 공지 전에 나왔으면 해당한다 (CVE-2022-21476)', () => {
		const entry = {
			id: 'CVE-2022-21476',
			date: '2022-04-19',
			affected: [{ line: '11', lastAffected: '11.0.14' }]
		};
		expect(isOpenjdkAffected(at('11.0.14.1+1', '2022-02-10'), entry)).toBe(true);
		expect(isOpenjdkAffected(at('11.0.15+10', '2022-04-22'), entry)).toBe(false);
	});

	it('머리말에 상한이 빠진 계열은 날짜로 본다 (CVE-2021-35567)', () => {
		const [entry] = parseOpenjdkAdvisory(OCTOBER_2021, '2021-10-19');
		expect(entry.affected.at(-1)).toEqual({ line: '17', lastAffected: undefined });
		expect(isOpenjdkAffected(at('17+35', '2021-09-22'), entry)).toBe(true);
		expect(isOpenjdkAffected(at('17.0.1+12', '2021-10-27'), entry)).toBe(false);
	});
});

describe('expandVector', () => {
	it('값만 적은 벡터를 푼다', () => {
		expect(expandVector('NLNNUHHN', '3.1')).toBe('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:N');
	});

	it('읽을 수 없는 벡터는 추측하지 않는다', () => {
		expect(expandVector('NLNNU', '3.1')).toBeUndefined();
		expect(expandVector('XLNNUHHN', '3.1')).toBeUndefined();
	});
});
