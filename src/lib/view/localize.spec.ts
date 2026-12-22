import { describe, expect, it } from 'vitest';
import type { PackageData, Vulnerability } from '#lib/data/types.ts';
import { localize } from './localize.ts';

const vulnerability = (sourceId: string, title: string, summary?: string): Vulnerability => ({
	id: sourceId,
	sourceId,
	aliases: [],
	title,
	summary,
	severity: 'high',
	published: '2026-01-01',
	intervals: [],
	links: []
});

const data: PackageData = {
	ecosystem: 'npm',
	slug: 'lodash',
	name: 'lodash',
	versions: [],
	vulnerabilities: [
		vulnerability('GHSA-1', 'Prototype Pollution in lodash', 'Versions before 4.17.11 are vulnerable.'),
		vulnerability('GHSA-2', 'Command Injection in lodash')
	],
	related: [
		{ name: 'lodash-es', latestCount: 0, vulnerabilities: [vulnerability('GHSA-1', 'Prototype Pollution in lodash')] }
	]
};

describe('localize', () => {
	it('번역이 있는 취약점은 번역문으로 바꾸고 원문을 같이 둔다', () => {
		const localized = localize(data, {
			'GHSA-1': { title: 'lodash의 프로토타입 오염', summary: '4.17.11 이전 버전이 취약합니다.' }
		});
		expect(localized.vulnerabilities[0]).toMatchObject({
			title: 'lodash의 프로토타입 오염',
			summary: '4.17.11 이전 버전이 취약합니다.',
			original: {
				title: 'Prototype Pollution in lodash',
				summary: 'Versions before 4.17.11 are vulnerable.'
			}
		});
		expect(localized.related[0].vulnerabilities[0].title).toBe('lodash의 프로토타입 오염');
	});

	it('번역이 없는 취약점은 그대로 둔다', () => {
		const localized = localize(data, {});
		expect(localized.vulnerabilities[1]).toBe(data.vulnerabilities[1]);
		expect(localized.vulnerabilities[1].original).toBeUndefined();
	});
});
