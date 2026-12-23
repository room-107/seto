import { describe, expect, it } from 'vitest';
import { mysqlCpuRows } from './mysql-advisories.ts';
import { oracleCpuUrls } from './oracle-cpu.ts';

const row = (id: string, product: string, component: string, versions: string) =>
	`<tr><td><a>${id}</a></td><td>${product}</td><td>${component}</td><td>${versions}</td></tr>`;

describe('Oracle CPU에서 MySQL Server 공지를 읽기', () => {
	it('공지 목록에 실제로 있는 최근 분기·월간 주소만 가져온다', () => {
		const links = [
			'/security-alerts/cpuoct2026.html',
			'/security-alerts/cspunov2026.html',
			'/security-alerts/cpuoct2026.html',
			'/security-alerts/cpuoct2022.html',
			'/security-alerts/cpuoct2026verbose.html'
		].map((url) => `<a href="${url}">공지</a>`).join('');
		expect(oracleCpuUrls(links, 2024)).toEqual([
			'https://www.oracle.com/security-alerts/cpuoct2026.html',
			'https://www.oracle.com/security-alerts/cspunov2026.html'
		]);
	});

	it('Server와 Cluster가 함께 있으면 Server 범위만 남기고 외부 라이브러리와 Shell을 뺀다', () => {
		const pages = [
			row('CVE-2026-101781', 'MySQL Server, MySQL Cluster', 'Server: Group Replication GCS',
				'MySQL Server: 8.4.0-8.4.12; MySQL Cluster: 8.0.0-8.0.49'),
			row('CVE-2026-9547', 'MySQL Server, MySQL Cluster', 'Server: Compiling (curl)',
				'MySQL Server: 8.4.0-8.4.12'),
			row('CVE-2026-34317', 'MySQL Shell', 'Shell', '8.4.5 and prior'),
			row('CVE-2025-21566', 'MySQL Server', 'Server', '9.1.0 and prior')
		].join('');
		expect(mysqlCpuRows(pages)).toEqual([
			{ id: 'CVE-2026-101781', versions: '8.4.0-8.4.12' },
			{ id: 'CVE-2025-21566', versions: '9.1.0 and prior' }
		]);
	});
});
