import { describe, expect, it } from 'vitest';
import type { CveContainer } from './cve-list.ts';
import { readOracleBounds } from './oracle-java.ts';

const affected = (product: string, versions: string[]) => ({
	product,
	versions: versions.map((version) => ({ version, status: 'affected' }))
});

const record = (component: string, entries: CveContainer['affected']): CveContainer => ({
	descriptions: [
		{ lang: 'en', value: `Vulnerability in Oracle Java SE (component: ${component}).` }
	],
	affected: entries
});

describe('readOracleBounds', () => {
	it('계열마다 버전 하나를 읽고 GraalVM과 성능판은 뺀다 (CVE-2026-114938)', () => {
		const cna = record('Compiler', [
			affected('Oracle Java SE', ['8u511b33-perf', '17.0.21.0.3', '21.0.13.0.3', '25.0.5.0.3']),
			affected('Oracle GraalVM Enterprise Edition', ['21.3.20.0.3'])
		]);
		expect(readOracleBounds(cna)).toEqual({
			17: '17.0.21.0.3',
			21: '21.0.13.0.3',
			25: '25.0.5.0.3'
		});
	});

	it('버전 칸에 섞인 제품 이름을 다음 이름이 나올 때까지 잇는다 (CVE-2020-14796)', () => {
		const cna = record('Libraries', [
			affected('Java SE JDK and JRE', [
				'Java SE: 7u271',
				'8u261',
				'11.0.8',
				'15; Java SE Embedded: 8u261'
			])
		]);
		expect(readOracleBounds(cna)).toEqual({ 7: '7u271', 8: '8u262', 11: '11.0.8', 15: '15' });
	});

	it('한 칸에 쉼표로 이어 적은 옛 기록도 읽는다 (CVE-2019-2762)', () => {
		const cna = record('Utilities', [
			affected('Java', ['Java SE: 7u221, 8u212, 11.0.3, 12.0.1', 'Java SE Embedded: 8u211'])
		]);
		expect(readOracleBounds(cna)).toEqual({ 7: '7u221', 8: '8u212', 11: '11.0.3', 12: '12.0.1' });
	});

	it('8의 번호는 OpenJDK 번호로 바꾸고 빌드 표시는 뗀다 (CVE-2026-114939, CVE-2026-21945)', () => {
		const november = record('JGSS', [affected('Oracle Java SE', ['8u511b33', '8u511b33-perf'])]);
		const january = record('Security', [affected('Oracle Java SE', ['8u471', '8u471-b50'])]);
		expect(readOracleBounds(november)).toEqual({ 8: '8u512' });
		expect(readOracleBounds(january)).toEqual({ 8: '8u472' });
	});

	it('Oracle 배포판에만 있는 구성 요소는 읽지 않는다 (CVE-2025-50063)', () => {
		expect(readOracleBounds(record('Install', [affected('Oracle Java SE', ['8u451'])]))).toEqual({});
	});
});
