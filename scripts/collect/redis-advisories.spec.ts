import { describe, expect, it } from 'vitest';
import { dottedScheme } from '#lib/versions/dotted.ts';
import { affectedBeforeRedisFix, redisReleaseFixes } from './redis-advisories.ts';

const scheme = dottedScheme();

describe('Redis 릴리스 노트의 수정 버전', () => {
	it('같은 CVE가 뒤의 노트에 다시 나와도 계열별 첫 수정 버전을 쓴다', () => {
		const fix = redisReleaseFixes(
			[
				{ tag_name: '6.2.4', body: 'CVE-2021-29477' },
				{ tag_name: 'v6.2.3', body: 'CVE-2021-29477' },
				{ tag_name: '6.0.13', body: 'CVE-2021-29477' },
				{ tag_name: '6.2.2', prerelease: true, body: 'CVE-2021-29477' },
				{ tag_name: '6.2.1', draft: true, body: 'CVE-2021-29477' }
			],
			scheme
		);
		expect(affectedBeforeRedisFix(fix, '6.2.2', scheme)).toEqual(['CVE-2021-29477']);
		expect(affectedBeforeRedisFix(fix, '6.2.3', scheme)).toEqual([]);
		expect(affectedBeforeRedisFix(fix, '6.0.12', scheme)).toEqual(['CVE-2021-29477']);
		expect(affectedBeforeRedisFix(fix, '6.1.0', scheme)).toEqual([]);
	});
});
