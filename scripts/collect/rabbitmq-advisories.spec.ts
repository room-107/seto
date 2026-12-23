import { describe, expect, it } from 'vitest';
import { dottedScheme } from '#lib/versions/dotted.ts';
import type { GithubAdvisory } from './github-advisories.ts';
import { readRabbitmqAdvisory } from './rabbitmq-advisories.ts';

const advisory = (fields: Partial<GithubAdvisory>): GithubAdvisory => ({
	ghsa_id: 'GHSA-aaaa-bbbb-cccc',
	cve_id: null,
	summary: '제목',
	description: null,
	severity: 'high',
	html_url: 'https://github.com/rabbitmq/rabbitmq-server/security/advisories/GHSA-aaaa-bbbb-cccc',
	published_at: '2026-12-07T00:00:00Z',
	updated_at: null,
	withdrawn_at: null,
	vulnerabilities: [
		{
			package: { name: 'amqp10_client' },
			vulnerable_version_range: '>= 4.3.0, < 4.3.9',
			patched_versions: '4.3.9'
		},
		{ package: { name: '' }, vulnerable_version_range: '>= 4.0.0, <= 4.0.25', patched_versions: null }
	],
	...fields
});

const read = (fields: Partial<GithubAdvisory>, cves: string[] = []) =>
	readRabbitmqAdvisory(advisory(fields), cves, dottedScheme());

describe('readRabbitmqAdvisory', () => {
	it('패키지 칸의 이름과 상관없이 서버의 범위로 읽는다', () => {
		const [statement] = read({ cve_id: 'CVE-2026-1' });
		expect(statement).toMatchObject({
			id: 'CVE-2026-1',
			aliases: ['GHSA-aaaa-bbbb-cccc'],
			published: '2026-12-07',
			intervals: [
				{ introduced: '4.3.0', fixed: '4.3.9' },
				{ introduced: '4.0.0', lastAffected: '4.0.25' }
			],
			fixed: ['4.3.9']
		});
		expect(statement.standalone).toBeUndefined();
	});

	it('다른 기관이 번호를 낸 공지는 그 CVE에 붙인다', () => {
		expect(read({}, ['CVE-2026-2']).map(({ id, aliases }) => [id, aliases])).toEqual([
			['CVE-2026-2', ['GHSA-aaaa-bbbb-cccc']]
		]);
	});

	it('번호가 없는 공지는 공지 번호의 취약점으로 만든다', () => {
		const [statement] = read({});
		expect(statement.id).toBe('GHSA-aaaa-bbbb-cccc');
		expect(statement.standalone).toMatchObject({ severity: 'high', unreviewed: true });
	});

	it('범위를 읽지 못한 공지와 거둬들인 공지를 구별한다', () => {
		const vulnerabilities = [
			{ package: null, vulnerable_version_range: 'older releases', patched_versions: null }
		];
		expect(read({ vulnerabilities })[0]).toMatchObject({ intervals: [], unread: expect.any(String) });
		const [withdrawn] = read({ withdrawn_at: '2026-12-08T00:00:00Z' });
		expect(withdrawn.intervals).toEqual([]);
		expect(withdrawn.unread).toBeUndefined();
	});
});
