import { describe, expect, it } from 'vitest';
import type { Interval, Vulnerability } from '#lib/data/types.ts';
import { dottedScheme } from '#lib/versions/dotted.ts';
import {
	beforeEach as beforeEachFix,
	beyondLineFixes,
	joinListed,
	withStatedFixes,
	withoutUnpublishedFixes,
	type VendorStatement
} from './vendor-statement.ts';
import { applyStatement, withoutSharedAliases, withPreviousStatements } from './vendor-statements.ts';

const scheme = dottedScheme();

const vulnerability = (fields: Partial<Vulnerability>): Vulnerability => ({
	id: 'CVE-2026-1',
	sourceId: 'CVE-2026-1',
	aliases: [],
	title: '제목',
	severity: 'high',
	published: '2026-01-01',
	intervals: [],
	links: [{ kind: 'vendor', url: 'https://example.com/1' }],
	...fields
});

const statement = (fields: Partial<VendorStatement>): VendorStatement => ({
	id: 'CVE-2026-1',
	aliases: [],
	url: 'https://example.com/1',
	intervals: [],
	fixed: [],
	...fields
});

describe('beforeEach', () => {
	it('고친 버전마다 앞 계열이 끝난 뒤부터로 나눈다', () => {
		expect(beforeEachFix(['8.2.1', '7.17.4'])).toEqual([
			{ fixed: '7.17.4' },
			{ introduced: '8.0.0', fixed: '8.2.1' }
		]);
		expect(beforeEachFix(['8.17.6', '8.18.1'], true)).toEqual([
			{ lastAffected: '8.17.6' },
			{ introduced: '8.18.0', lastAffected: '8.18.1' }
		]);
	});
});

describe('beyondLineFixes', () => {
	const beyond = (fixes: string[], intervals: Interval[]) =>
		beyondLineFixes(fixes, intervals, scheme);

	it('기록이 같은 수정 버전을 적었으면 시작 버전도 기록을 따른다', () => {
		expect(beyond(['8.0.24'], [{ introduced: '8.0.5', fixed: '8.0.24' }])).toEqual([]);
		expect(beyond(['8.0.24'], [{ introduced: '8.0.5', lastAffected: '8.0.23' }])).toEqual([]);
	});

	it('기록보다 늦게 고쳤거나 기록이 빠뜨린 계열은 처음부터 해당한다', () => {
		expect(beyond(['8.0.24', '7.0.12'], [{ introduced: '8.0.0', fixed: '8.0.10' }])).toEqual([
			{ introduced: '8.0.0', fixed: '8.0.24' },
			{ introduced: '7.0.0', fixed: '7.0.12' }
		]);
	});

	it('한 계열을 두 번 고쳤으면 마지막 수정을 따른다', () => {
		expect(beyond(['8.0.26', '8.0.28'], [{ introduced: '8.0.0', fixed: '8.0.26' }])).toEqual([
			{ introduced: '8.0.0', fixed: '8.0.28' }
		]);
	});

	it('계열의 첫 버전에서 이미 고친 계열은 더하지 않는다', () => {
		expect(beyond(['9.0.0'], [])).toEqual([]);
	});
});

describe('withoutUnpublishedFixes', () => {
	const published = ['4.1.7', '4.1.8', '4.2.9', '4.3.9'];
	const tidy = (fixed: string) => withoutUnpublishedFixes([{ fixed }], published, scheme)[0];

	it('받을 수 없는 수정 버전은 상한으로만 적는다', () => {
		expect(tidy('4.1.8')).toEqual({ fixed: '4.1.8' });
		expect(tidy('4.1.19')).toEqual({ before: '4.1.19' });
		expect(tidy('4.4.0')).toEqual({ before: '4.4.0' });
	});

	it('버전 목록에 없는 옛 계열은 배포되지 않았다고 단정하지 않는다', () => {
		expect(tidy('3.6.16')).toEqual({ fixed: '3.6.16' });
	});
});

describe('withStatedFixes', () => {
	const last = (lastAffected: string) => [{ introduced: '3.2.0', lastAffected }];

	it('같은 계열의 고친 버전을 붙이고, 그 사이 버전도 해당한다고 본다', () => {
		expect(withStatedFixes(last('3.2.1'), ['3.3.0', '3.2.3', '3.1.2'], scheme)).toEqual([
			{ introduced: '3.2.0', fixed: '3.2.3' }
		]);
	});

	it('다른 계열에서만 고쳤으면 마지막 해당 버전을 그대로 둔다', () => {
		expect(withStatedFixes(last('3.2.1'), ['3.9.1'], scheme)).toEqual(last('3.2.1'));
	});
});

it('하나씩 적은 버전은 사이에 빠진 버전이 없을 때만 잇는다', () => {
	const single = (version: string) => ({ introduced: version, lastAffected: version });
	expect(
		joinListed(
			[single('2.3.0'), single('2.2.1'), single('2.2.0'), { fixed: '1.0.0' }],
			['2.2.0', '2.2.1', '2.2.2', '2.3.0'],
			scheme
		)
	).toEqual([{ fixed: '1.0.0' }, { introduced: '2.2.0', lastAffected: '2.2.1' }, single('2.3.0')]);
});

describe('applyStatement', () => {
	const published = ['8.0.9', '8.0.10', '8.0.11'];

	it('제조사 자료가 더 넓으면 넓히고 받을 수 없는 수정 버전을 권하지 않는다', () => {
		const known = vulnerability({ intervals: [{ introduced: '8.0.0', fixed: '8.0.10' }] });
		expect(applyStatement(known, statement({ lineFixes: ['8.0.12'] }), published, scheme)).toMatchObject({
			intervals: [{ introduced: '8.0.0', before: '8.0.12' }],
			widened: [{ introduced: '8.0.0', before: '8.0.12' }]
		});
	});

	it('제조사 자료가 더 좁아도 기록을 좁히지 않는다', () => {
		const known = vulnerability({ intervals: [{ introduced: '8.0.0', fixed: '8.0.11' }] });
		const narrow = statement({ intervals: [{ introduced: '8.0.10', fixed: '8.0.11' }] });
		const result = applyStatement(known, narrow, published, scheme);
		expect(result.intervals).toEqual(known.intervals);
		expect(result.widened).toBeUndefined();
	});
});

describe('withPreviousStatements', () => {
	const widened = vulnerability({ widened: [{ introduced: '8.0.0', fixed: '8.0.24' }] });

	it('자료가 없어지거나 읽히지 않으면 지난번에 더한 범위를 지킨다', () => {
		for (const current of [[], [statement({ unread: '로그인해야 볼 수 있다' })]]) {
			const { statements, carried } = withPreviousStatements(
				new Map(current.map((item) => [item.id, item])),
				[widened]
			);
			expect(carried).toEqual(['CVE-2026-1']);
			expect(statements.get('CVE-2026-1')?.intervals).toEqual(widened.widened);
		}
	});

	it('공지에서 보충한 취약점도 지킨다', () => {
		const supplemented = vulnerability({
			id: 'GHSA-aaaa-bbbb-cccc',
			unreviewed: true,
			intervals: [{ fixed: '4.3.9' }]
		});
		const { statements } = withPreviousStatements(new Map(), [supplemented]);
		expect(statements.get(supplemented.id)?.standalone).toEqual(supplemented);
	});

	it('다시 읽은 자료나 CVE 번호를 새로 받은 공지가 있으면 그것을 따른다', () => {
		const current = statement({ intervals: [{ fixed: '8.0.12' }], aliases: ['GHSA-aaaa-bbbb-cccc'] });
		const renamed = vulnerability({
			id: 'GHSA-aaaa-bbbb-cccc',
			unreviewed: true,
			intervals: [{ fixed: '4.3.9' }]
		});
		const { statements, carried } = withPreviousStatements(
			new Map([[current.id, current]]),
			[widened, renamed]
		);
		expect(carried).toEqual([]);
		expect([...statements.values()]).toEqual([current]);
	});
});

it('여러 CVE를 다룬 공지의 번호는 다른 번호로 두지 않는다', () => {
	const list = [
		statement({ id: 'CVE-2026-1', aliases: ['ESA-2026-227'] }),
		statement({ id: 'CVE-2026-2', aliases: ['ESA-2026-227'] }),
		statement({ id: 'CVE-2026-3', aliases: ['ESA-2026-228'] })
	];
	const result = withoutSharedAliases(new Map(list.map((item) => [item.id, item])));
	expect([...result.values()].map(({ aliases }) => aliases)).toEqual([[], [], ['ESA-2026-228']]);
});
