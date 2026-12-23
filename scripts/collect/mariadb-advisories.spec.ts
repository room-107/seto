import { describe, expect, it } from 'vitest';
import { dottedScheme } from '#lib/versions/dotted.ts';
import { mariaDbAffected, readMariaDbAdvisories } from './mariadb-advisories.ts';

const scheme = dottedScheme();

describe('MariaDB Community Server 공식 목록', () => {
	it('서버의 수정 릴리스만 읽고 커넥터와 계열 단독 링크는 버전으로 보지 않는다', () => {
		const doc = [
			'| [CVE-2026-107819](https://www.cve.org/CVERecord?id=CVE-2026-107819) | 2026-10-09 | 5.9 | ' +
				'[Connector/C 3.4.10](https://mariadb.com/docs/release-notes/connectors/c/3.4/3.4.10.md), ' +
				'[12.3.3](https://mariadb.com/docs/release-notes/community-server/12.3/12.3.3.md) |',
			'| [CVE-2012-0496](https://www.cve.org/CVERecord?id=CVE-2012-0496) | 2012-01-17 | | ' +
				'[5.5](https://mariadb.com/docs/release-notes/community-server/old-releases/5.5/overview.md) |'
		].join('\n');
		expect(readMariaDbAdvisories(doc)).toEqual([
			{ id: 'CVE-2026-107819', date: '2026-10-09', score: 5.9, fixed: ['12.3.3'] }
		]);
	});

	it('같은 계열의 첫 수정 버전보다 낮을 때만 해당한다', () => {
		const item = {
			id: 'CVE-2026-107819',
			date: '2026-10-09',
			fixed: ['12.3.4', '11.8.9', '12.3.3']
		};
		expect(mariaDbAffected('12.3.2', item, scheme)).toBe(true);
		expect(mariaDbAffected('12.3.3', item, scheme)).toBe(false);
		expect(mariaDbAffected('11.8.8', item, scheme)).toBe(true);
		expect(mariaDbAffected('11.4.12', item, scheme)).toBe(false);
	});
});
