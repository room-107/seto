import { describe, expect, it } from 'vitest';
import { identify, updateRecords } from './records.ts';

const item = (id: string, published: string, aliases: string[] = [], sourceId = id) => ({
	id,
	sourceId,
	aliases,
	published
});

const NOW = '2026-12-23T19:17:00.000Z';
const NEXT = '2026-12-24T19:17:00.000Z';

describe('updateRecords', () => {
	it('늦게 등록된 취약점은 공개일이 아니라 처음 본 시각으로 적어 알림에서 빠지지 않게 한다', () => {
		const old = item('CVE-1', '2026-12-20');
		const late = item('CVE-2', '2026-12-10');
		const records = updateRecords([old], {}, [old, late], NOW);
		expect(identify(old, records['CVE-1']).date).toBe('2026-12-20');
		expect(identify(late, records['CVE-2']).date).toBe(NOW);
	});

	it('다음 수집에서 다시 돌려도 날짜와 번호가 그대로다', () => {
		const list = [item('CVE-1', '2026-12-20'), item('CVE-2', '2026-12-10')];
		const first = updateRecords([list[0]], {}, list, NOW);
		expect(updateRecords(list, first, list, NEXT)).toEqual(first);
	});

	it('검토가 끝나 공개일이 바뀌어도 처음 내보낸 날짜를 지킨다', () => {
		const before = item('CVE-1', '2026-12-10');
		const reviewed = item('CVE-1', '2026-12-22', ['GHSA-1'], 'GHSA-1');
		const records = updateRecords([before], {}, [reviewed], NOW);
		expect(identify(reviewed, records['CVE-1'])).toEqual({ date: '2026-12-10', guid: 'CVE-1' });
	});

	it('GHSA에 CVE 번호가 붙어도, 그 뒤로도 고유 번호가 그대로다', () => {
		const before = item('GHSA-1', '2026-12-10');
		const named = item('CVE-9', '2026-12-10', ['GHSA-1'], 'GHSA-1');
		const first = updateRecords([before], {}, [named], NOW);
		expect(identify(named, first['CVE-9'])).toEqual({ date: '2026-12-10', guid: 'GHSA-1' });
		expect(updateRecords([named], first, [named], NEXT)).toEqual(first);
	});

	it('한꺼번에 들어온 옛 취약점은 새 소식으로 보내지 않는다', () => {
		const old = item('CVE-1', '2021-01-01');
		const undated = item('CVE-2', '');
		expect(updateRecords([], {}, [old, undated], NOW)).toEqual({});
	});

	it('처음 수집한 패키지는 공개일을 그대로 쓴다', () => {
		expect(updateRecords(undefined, {}, [item('CVE-1', '2026-12-22')], NOW)).toEqual({});
	});
});
