import { describe, expect, it } from 'vitest';
import type { Vulnerability } from '#lib/data/types.ts';
import { mergeBundled } from './bundled.ts';

const record = (id: string, published: string, aliases: string[] = []): Vulnerability => ({
	id,
	sourceId: `GHSA-${id}`,
	aliases,
	title: id,
	severity: 'high',
	published,
	intervals: [],
	links: []
});

describe('mergeBundled', () => {
	it('같이 설치되는 패키지의 취약점을 최신순으로 합치고 패키지 이름을 붙인다', () => {
		const own = [record('CVE-3', '2026-03-01'), record('CVE-1', '2026-01-01')];
		const merged = mergeBundled(own, [
			{ name: '@vue/server-renderer', vulnerabilities: [record('CVE-2', '2026-02-01')] }
		]);
		expect(merged.all.map((vulnerability) => vulnerability.id)).toEqual(['CVE-3', 'CVE-2', 'CVE-1']);
		expect(merged.all[1].package).toBe('@vue/server-renderer');
		expect(merged.own).toEqual([0, 2]);
		expect(merged.bundled.get('@vue/server-renderer')).toEqual([1]);
	});

	it('본체나 다른 패키지에 이미 있는 취약점은 다시 넣지 않는다', () => {
		const own = [record('CVE-1', '2026-01-01')];
		const merged = mergeBundled(own, [
			{ name: 'a', vulnerabilities: [record('X-1', '2026-01-01', ['CVE-1']), record('CVE-2', '2026-02-01')] },
			{ name: 'b', vulnerabilities: [record('CVE-2', '2026-02-01')] }
		]);
		expect(merged.all.map((vulnerability) => vulnerability.id)).toEqual(['CVE-2', 'CVE-1']);
		expect(merged.all[1].package).toBeUndefined();
		expect(merged.bundled.get('a')).toEqual([1, 0]);
		expect(merged.bundled.get('b')).toEqual([0]);
	});
});
