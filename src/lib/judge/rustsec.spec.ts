import { describe, expect, it } from 'vitest';
import { dottedScheme } from '#lib/versions/dotted.ts';
import { introducedIn, parseRustsec, startingAt } from './rustsec.ts';

const scheme = dottedScheme();

/** advisory-db의 rust/std/CVE-2020-36317.md 앞부분. */
const RETAIN = `\`\`\`toml
[advisory]
id = "CVE-2020-36317"
package = "std"
date = "2020-10-28"

[versions]
patched = [">= 1.49.0"]
unaffected = ["< 1.26.0"]
\`\`\`

# Panic safety issue in \`String::retain\`
`;

describe('parseRustsec', () => {
	it('TOML 머리말에서 번호, 묶음, 버전 조건을 읽는다', () => {
		expect(parseRustsec(RETAIN)).toEqual({
			id: 'CVE-2020-36317',
			package: 'std',
			patched: ['>= 1.49.0'],
			unaffected: ['< 1.26.0']
		});
	});

	it('철회한 항목은 읽지 않는다', () => {
		const withdrawn = RETAIN.replace('date =', 'withdrawn = "2021-01-01"\ndate =');
		expect(parseRustsec(withdrawn)).toBeUndefined();
	});
});

describe('introducedIn', () => {
	it('CVE-2020-36317은 1.26.0에 들어왔다', () => {
		expect(introducedIn(parseRustsec(RETAIN)!, scheme)).toBe('1.26.0');
	});

	it('처음부터 해당 없는 버전이 적혀 있지 않으면 모른다(CVE-2021-29922)', () => {
		const advisory = { id: 'CVE-2021-29922', package: 'std', patched: ['>= 1.53.0'], unaffected: [] };
		expect(introducedIn(advisory, scheme)).toBeUndefined();
	});
});

describe('startingAt', () => {
	it('NVD가 비워 둔 시작을 채운다(CVE-2020-36317)', () => {
		expect(startingAt([{ fixed: '1.49.0' }], '1.26.0', scheme)).toEqual([
			{ introduced: '1.26.0', fixed: '1.49.0' }
		]);
	});

	it('이미 적힌 시작은 바꾸지 않는다(CVE-2021-31162)', () => {
		const intervals = [{ introduced: '1.48.0', fixed: '1.52.0' }];
		expect(startingAt(intervals, '1.20.0', scheme)).toEqual(intervals);
	});

	it('상한 이상인 시작은 넣지 않는다', () => {
		expect(startingAt([{ fixed: '1.2.0' }], '1.2.0', scheme)).toEqual([{ fixed: '1.2.0' }]);
	});
});
