import { describe, expect, it } from 'vitest';
import { dottedScheme } from '#lib/versions/dotted.ts';
import type { CveAffected, CveRecord } from './cve-list.ts';
import { entryFiles, nodeRecordRanges } from './node-core.ts';

const scheme = dottedScheme(([major]) => String(major));

function record(affected: CveAffected[], state = 'PUBLISHED'): CveRecord {
	return {
		cveMetadata: { cveId: 'CVE-2026-143945', state },
		containers: { cna: { affected } }
	};
}

const node: CveAffected = {
	vendor: 'nodejs',
	product: 'node',
	versions: [{ version: '26.0.0', status: 'affected', lessThan: '26.15.1', versionType: 'semver' }]
};

describe('entryFiles', () => {
	it('번호로 된 개별 파일만 고르고, 늦게 갱신되는 합본은 읽지 않는다', () => {
		const file = (name: string) => ({ name, download_url: `https://example.com/${name}` });
		expect(entryFiles([file('1.json'), file('index.json'), file('236.json'), file('README.md')])).toEqual([
			'https://example.com/1.json',
			'https://example.com/236.json'
		]);
	});

	it('개별 파일이 하나도 없으면 취약점이 없는 것으로 넘기지 않고 멈춘다', () => {
		expect(() => entryFiles([{ name: 'index.json', download_url: 'x' }])).toThrow();
	});
});

describe('nodeRecordRanges', () => {
	it('CVE 기록이 적은 Node.js의 고친 버전을 범위로 읽는다', () => {
		expect(nodeRecordRanges(record([node]), scheme)).toEqual([
			{ introduced: '26.0.0', fixed: '26.15.1' }
		]);
	});

	it('같은 기관이 낸 다른 제품의 기록은 쓰지 않는다', () => {
		expect(nodeRecordRanges(record([{ ...node, product: 'undici' }]), scheme)).toBeUndefined();
	});

	it('공개되지 않았거나 범위를 일부만 읽을 수 있으면 쓰지 않는다', () => {
		expect(nodeRecordRanges(undefined, scheme)).toBeUndefined();
		expect(nodeRecordRanges(record([node], 'REJECTED'), scheme)).toBeUndefined();
		const vague = [...(node.versions ?? []), { version: 'older builds', status: 'affected' }];
		expect(nodeRecordRanges(record([{ ...node, versions: vague }]), scheme)).toBeUndefined();
	});
});
