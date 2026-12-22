import { describe, expect, it } from 'vitest';
import type { PackageData, Vulnerability } from '#lib/data/types.ts';
import { hasLockstepRelated, relatedAt } from './related.ts';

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

const data: PackageData = {
	ecosystem: 'npm',
	slug: 'react',
	name: 'react',
	vulnerabilities: [],
	versions: [],
	related: [
		{
			name: 'react-server-dom-webpack',
			latestCount: 0,
			lockstep: true,
			vulnerabilities: [vulnerability('CVE-1'), vulnerability('CVE-2')]
		},
		{
			name: 'react-server-dom-parcel',
			latestCount: 0,
			lockstep: true,
			vulnerabilities: [vulnerability('CVE-1')]
		}
	]
};

describe('relatedAt', () => {
	it('여러 관련 패키지에 걸린 같은 취약점은 한 줄로 묶는다', () => {
		const hits = relatedAt(data, {
			version: '19.0.0',
			released: '2026-01-01',
			line: '19',
			vulns: [],
			related: { 'react-server-dom-webpack': [0, 1], 'react-server-dom-parcel': [0] }
		});
		expect(hits.map((hit) => [hit.vulnerability.id, hit.packages])).toEqual([
			['CVE-1', ['react-server-dom-webpack', 'react-server-dom-parcel']],
			['CVE-2', ['react-server-dom-webpack']]
		]);
	});

	it('관련 패키지 취약점이 없는 버전은 비어 있다', () => {
		expect(relatedAt(data, { version: '1.0.0', released: '', line: '1', vulns: [] })).toEqual([]);
	});
});

describe('hasLockstepRelated', () => {
	it('함께 배포되는 관련 패키지가 있을 때만 열을 둔다', () => {
		expect(hasLockstepRelated(data)).toBe(true);
		expect(hasLockstepRelated({ ...data, related: [] })).toBe(false);
	});
});
