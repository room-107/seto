import { describe, expect, it } from 'vitest';
import type { PackageData, VersionEntry, Vulnerability } from '#lib/data/types.ts';
import { MAX_PREVIEW, previewVersions } from './preview.ts';

const vulnerability = (id: string): Vulnerability => ({
	id,
	sourceId: id,
	aliases: [],
	title: id,
	severity: 'high',
	published: '2026-01-01',
	intervals: [],
	links: []
});

const entry = (version: string, more: Partial<VersionEntry> = {}): VersionEntry => ({
	version,
	released: '2026-01-01',
	line: version.split('.')[0],
	vulns: [],
	...more
});

const data = (versions: VersionEntry[], related: PackageData['related'] = []): PackageData => ({
	ecosystem: 'npm',
	slug: 'kit',
	name: 'kit',
	versions,
	vulnerabilities: [vulnerability('CVE-1')],
	related
});

describe('previewVersions', () => {
	it('조건을 걸지 않은 표처럼 프리릴리스와 지원 종료 버전을 빼고 앞에서부터 담는다', () => {
		const preview = previewVersions(
			data([
				entry('3.0.0-beta', { prerelease: true }),
				entry('2.0.0'),
				entry('1.1.0', { vulns: [0], safe: '1.2.0' }),
				entry('0.9.0', { eol: true })
			])
		);
		expect(preview.rows.map((row) => [row.entry.version, row.top])).toEqual([
			['2.0.0', 'none'],
			['1.1.0', 'high']
		]);
		expect(preview.modules).toBeUndefined();
	});

	it('정해진 줄 수까지만 담는다', () => {
		const versions = Array.from({ length: MAX_PREVIEW + 5 }, (_, index) => entry(`1.${index}.0`));
		expect(previewVersions(data(versions)).rows).toHaveLength(MAX_PREVIEW);
	});

	it('선택 모듈의 건수는 담은 줄과 그 권장 버전의 것만 담는다', () => {
		const module = {
			name: 'module',
			latestCount: 0,
			lockstep: true as const,
			vulnerabilities: [vulnerability('CVE-2')]
		};
		const rest = Array.from({ length: MAX_PREVIEW }, (_, index) => entry(`1.${index}.0`));
		const versions = [
			entry('2.0.0', { vulns: [0], safe: '0.1.0', related: { module: [0] } }),
			...rest,
			entry('0.1.0', { related: { module: [0] } }),
			entry('0.0.1', { related: { module: [0] } })
		];
		const { modules } = previewVersions(data(versions, [module]));
		expect(modules?.get('2.0.0')).toBe(1);
		expect(modules?.get('0.1.0')).toBe(1);
		expect(modules?.has('0.0.1')).toBe(false);
	});
});
