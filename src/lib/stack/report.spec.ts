import { describe, expect, it } from 'vitest';
import type { KnownSeverity, PackageData, VersionEntry, Vulnerability } from '#lib/data/types.ts';
import type { StackCatalog, StackProduct } from './catalog.ts';
import { slugsOf, toItems, type StackItem } from './items.ts';
import { allowSending, librariesToCheck, libraryKey, type LibraryChecks } from './libraries.ts';
import {
	buildReport,
	filterByKind,
	filterByStatus,
	isListed,
	versionsInUse,
	type StackData
} from './report.ts';
import { decodeShare, encodeShare } from './share.ts';
import { isStorable } from './share-text.ts';
import type { Declared, Pin, StackSource } from './types.ts';

const vulnerability = (
	id: string,
	severity: KnownSeverity,
	more?: Partial<Vulnerability>
): Vulnerability => ({
	id,
	sourceId: id,
	aliases: [],
	title: id,
	severity,
	published: '2026-01-01',
	intervals: [],
	links: [],
	...more
});

const entry = (version: string, vulns: number[], more?: Partial<VersionEntry>): VersionEntry => ({
	version,
	released: '2026-01-01',
	line: version.split('.')[0],
	vulns,
	...more
});

const product = (
	slug: string,
	role: StackProduct['role'],
	ecosystem: StackProduct['ecosystem']
): StackProduct => ({
	slug,
	name: slug.toUpperCase(),
	role,
	ecosystem,
	latest: '1'
});

const kit: PackageData = {
	ecosystem: 'npm',
	slug: 'kit',
	name: 'KIT',
	versions: [
		entry('2.0.0', [], { related: { 'kit-server': [0] } }),
		entry('1.1.0', []),
		entry('1.0.0', [0, 1], { safe: '1.1.0' })
	],
	vulnerabilities: [vulnerability('CVE-1', 'high'), vulnerability('CVE-2', 'low')],
	related: [
		{
			name: 'kit-server',
			latestCount: 1,
			lockstep: true,
			vulnerabilities: [vulnerability('CVE-9', 'critical')]
		}
	]
};

const store: PackageData = {
	ecosystem: 'db',
	slug: 'store',
	name: 'STORE',
	versions: [
		entry('16.2', []),
		entry('16.1', [0], { safe: '16.2' }),
		entry('9.6', [], { eol: true })
	],
	vulnerabilities: [
		vulnerability('CVE-5', 'moderate', { kev: { added: '2026-01-01', ransomware: false } })
	],
	related: []
};

const catalog: StackCatalog = {
	products: [product('kit', 'frontend', 'npm'), product('store', 'database', 'db')],
	icons: {},
	names: { npm: { kit: 'kit', 'kit-dom': 'kit' }, docker: { store: 'store' } },
	prefixes: {},
	members: { npm: { 'kit-server': 'kit' } },
	derived: { 'geo/store': 'store' }
};
const data: StackData = new Map([
	['kit', kit],
	['store', store]
]);

const version = (text: string): Pin => ({ kind: 'version', version: text });
const declared = (
	source: StackSource,
	name: string,
	written: string,
	pin: Pin = source === 'docker' ? { kind: 'tag', tag: written } : version(written),
	file = 'a'
): Declared => ({ source, name, written, pin, file });

const reportOf = (...list: Declared[]) => buildReport(toItems(list, catalog).items, data, catalog);
const names = (report: ReturnType<typeof reportOf>) =>
	report.rows.map((row) => `${isListed(row) ? row.product.slug : row.name} ${row.version}`);

describe('toItems', () => {
	it('같은 제품의 같은 버전은 파일을 모아 한 줄로 묶는다', () => {
		const { items } = toItems(
			[
				declared('npm', 'kit', '1.0.0', undefined, 'web/package.json'),
				declared('npm', 'kit-dom', '1.0.0', undefined, 'web/package.json'),
				declared('npm', 'kit', '1.0.0', undefined, 'admin/package.json'),
				declared('npm', 'kit', '2.0.0', undefined, 'docs/package.json')
			],
			catalog
		);
		expect(items.map(({ written, files }) => [written, files])).toEqual([
			['1.0.0', ['web/package.json', 'admin/package.json']],
			['2.0.0', ['docs/package.json']]
		]);
	});

	it('본체의 표에 건수가 있는 관련 패키지는 본체가 같은 버전으로 있을 때만 그 줄에 맡긴다', () => {
		const together = reportOf(
			declared('npm', 'kit', '2.0.0'),
			declared('npm', 'kit-server', '2.0.0')
		);
		expect(names(together)).toEqual(['kit 2.0.0']);
		expect([...together.unknown, ...together.unregistered]).toEqual([]);

		// 본체가 없으면 등록되지 않은 라이브러리와 같다.
		const alone = toItems(
			[
				declared('npm', 'kit', '1.0.0'),
				declared('npm', 'kit-server', '2.0.0'),
				declared('npm', 'kit-server', '^2.0.0', { kind: 'open', reason: 'range' })
			],
			catalog
		).items;
		expect(buildReport(alone, data, catalog).unregistered).toMatchObject([
			{ name: 'kit-server', reason: 'waiting', written: '2.0.0' },
			{ name: 'kit-server', reason: 'range', written: '^2.0.0' }
		]);
		expect(librariesToCheck(allowSending(alone), new Map())).toEqual([
			{ source: 'npm', name: 'kit-server', version: '2.0.0' }
		]);
	});

	it('한도를 넘으면 등록되지 않은 스택부터 빼고 수를 알린다', () => {
		const many = Array.from({ length: 600 }, (_, index) =>
			declared('npm', `other-${index}`, '1.0.0')
		);
		const { items, dropped } = toItems([...many, declared('npm', 'kit', '1.0.0')], catalog);
		expect([items.length, dropped]).toEqual([500, 101]);
		expect(slugsOf(items)).toEqual(['kit']);
	});
});

describe('buildReport', () => {
	it('실제 공격, 심각도, 선택 모듈만 걸린 것, 지원 종료, 없음 순으로 놓는다', () => {
		const report = reportOf(
			declared('npm', 'kit', '1.1.0'),
			declared('docker', 'store', '9.6'),
			declared('npm', 'kit', '2.0.0'),
			declared('npm', 'kit', '1.0.0'),
			declared('docker', 'store', '16.1-alpine')
		);
		expect(names(report)).toEqual([
			'store 16.1',
			'kit 1.0.0',
			'kit 2.0.0',
			'store 9.6',
			'kit 1.1.0'
		]);
	});

	it('권장 버전의 선택 모듈에 취약점이 남아 있으면 그 건수를 함께 둔다', () => {
		const moved: PackageData = {
			...kit,
			versions: kit.versions.map((each) =>
				each.version === '1.0.0' ? { ...each, safe: undefined, saferLine: '2.0.0' } : each
			)
		};
		const { items } = toItems([declared('npm', 'kit', '1.0.0')], catalog);
		expect(buildReport(items, data, catalog).rows).toMatchObject([{ modulesAfter: 0 }]);
		expect(buildReport(items, new Map([['kit', moved]]), catalog).rows).toMatchObject([
			{ modulesAfter: 1 }
		]);
	});

	it('고를 버전이 모두 지원이 끝난 계열이면 알린다', () => {
		const { unknown } = reportOf(
			declared('docker', 'store', '9'),
			declared('docker', 'store', '16')
		);
		expect(unknown.map(({ written, eol }) => [written, eol])).toEqual([
			['9', true],
			['16', undefined]
		]);
	});

	it('선택 모듈만 걸린 줄은 취약점 있음에, 지원이 끝난 줄은 어느 쪽에도 들지 않는다', () => {
		const { rows } = reportOf(
			declared('npm', 'kit', '2.0.0'),
			declared('npm', 'kit', '1.1.0'),
			declared('docker', 'store', '9.6')
		);
		const versions = (status: 'affected' | 'clean') =>
			filterByStatus(rows, status).map(({ version }) => version);
		expect(versions('affected')).toEqual(['2.0.0']);
		expect(versions('clean')).toEqual(['1.1.0']);
		expect(filterByKind(rows, 'server')).toHaveLength(1);
		expect(filterByKind(rows, 'library')).toHaveLength(2);
	});

	it('버전을 정할 수 없으면 판정하지 않고 까닭을 적는다', () => {
		const { rows, unknown, unregistered } = reportOf(
			declared('npm', 'nothing', '1.0.0'),
			declared('npm', '@a/none', '^1.0.0', { kind: 'open', reason: 'range' }),
			declared('docker', 'store', '16'),
			declared('docker', 'store', 'latest'),
			declared('docker', 'geo/store', '16-3.4'),
			declared('npm', 'kit', '^1.0.0', { kind: 'open', reason: 'range' }),
			declared('npm', 'kit', '7.0.0'),
			declared('docker', 'inside.example.com/store', '16.1', { kind: 'open', reason: 'registry' })
		);
		expect(rows).toEqual([]);
		expect(
			unknown.map(({ name, reason, candidates }) => [name, reason, candidates?.length])
		).toEqual([
			['STORE', 'series', 2],
			['STORE', 'floating', 3],
			['STORE', 'derived', 3],
			['KIT', 'range', 2],
			['KIT', 'unlisted', 3],
			['inside.example.com/store', 'registry', undefined]
		]);
		// 등록되지 않은 스택은 고를 것이 없어 따로 센다.
		expect(unregistered).toMatchObject([
			{ name: '@a/none', written: '^1.0.0', files: ['a'] },
			{ name: 'nothing', written: '1.0.0', files: ['a'] }
		]);
	});

	it('같은 앞자리만 다르게 적힌 태그는 한 번만 묻고, 고르면 모두 채운다', () => {
		const { items } = toItems(
			[
				declared('docker', 'store', '16-alpine', undefined, 'a.yml'),
				declared('docker', 'store', '16-slim', undefined, 'b.yml')
			],
			catalog
		);
		const { unknown } = buildReport(items, data, catalog);
		expect(unknown).toMatchObject([{ written: '16', files: ['a.yml', 'b.yml'] }]);

		const picked = items.map((item): StackItem => ({ ...item, picked: '16.1' }));
		const { rows } = buildReport(picked, data, catalog);
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({
			files: ['a.yml', 'b.yml'],
			editable: { origin: 'file', ids: unknown[0].ids, candidates: ['16.2', '16.1'] }
		});
	});

	it('데이터를 받지 못한 제품은 안전하다고 하지 않고 확인 못 함에 둔다', () => {
		const { items } = toItems([declared('npm', 'kit', '1.1.0')], catalog);
		const { rows, unknown } = buildReport(items, new Map([['kit', 'failed']]), catalog);
		expect(rows).toEqual([]);
		expect(unknown).toMatchObject([{ reason: 'unavailable', name: 'KIT' }]);
	});

	it('이미 있는 버전을 알려 준다', () => {
		const report = reportOf(declared('npm', 'kit', '1.0.0'), declared('npm', 'kit', '2.0.0'));
		expect([...versionsInUse(report, 'kit')].toSorted()).toEqual(['1.0.0', '2.0.0']);
	});
});

describe('등록되지 않은 라이브러리', () => {
	const { items } = toItems(
		[
			declared('npm', 'kit', '1.0.0'),
			declared('npm', 'bad', '1.0.0'),
			declared('npm', 'good', '2.0.0'),
			declared('npm', 'inside', '3.0.0'),
			declared('npm', 'broken', '4.0.0'),
			declared('npm', 'later', '5.0.0'),
			declared('npm', 'loose', '^6.0.0', { kind: 'open', reason: 'range' }),
			declared('docker', 'some/image', '7')
		],
		catalog
	);
	const key = (name: string, version: string) => libraryKey({ source: 'npm', name, version });
	const checks: LibraryChecks = new Map([
		[
			key('bad', '1.0.0'),
			{ status: 'affected', vulnerabilities: [vulnerability('CVE-9', 'critical')], safe: '1.0.1' }
		],
		[key('good', '2.0.0'), { status: 'clean' }],
		[key('inside', '3.0.0'), { status: 'unlisted' }],
		[key('broken', '4.0.0'), { status: 'failed' }]
	]);

	it('버전이 하나로 정해진 라이브러리만 묻고, 등록된 제품과 이미지는 묻지 않는다', () => {
		const names = (list: ReturnType<typeof librariesToCheck>) => list.map(({ name }) => name);
		// 보내도 된다고 하기 전에는 아무것도 묻지 않는다.
		expect(librariesToCheck(items, new Map())).toEqual([]);
		const allowed = allowSending(items);
		expect(names(librariesToCheck(allowed, new Map()))).toEqual([
			'bad',
			'good',
			'inside',
			'broken',
			'later'
		]);
		// 답을 받은 것은 다시 묻지 않고, 실패한 것은 다시 묻는다.
		expect(names(librariesToCheck(allowed, checks))).toEqual(['broken', 'later']);
	});

	it('확인한 것만 위 표에 넣고, 확인하지 못한 것은 까닭과 함께 남긴다', () => {
		const report = buildReport(items, data, catalog, checks);
		expect(report.rows.filter((row) => !isListed(row))).toMatchObject([
			{ name: 'bad', version: '1.0.0', safe: '1.0.1', stats: { top: 'critical' } },
			{ name: 'good', version: '2.0.0', vulnerabilities: [] }
		]);
		expect(filterByStatus(report.rows, 'clean').map(({ name }) => name)).toEqual(['good']);
		expect(filterByKind(report.rows, 'server')).toEqual([]);
		expect(report.unregistered.map(({ name, reason }) => [name, reason])).toEqual([
			['broken', 'failed'],
			['inside', 'unpublished'],
			['later', 'waiting'],
			['loose', 'range'],
			['some/image', 'notLibrary']
		]);
		const counted = [...report.rows, ...report.unknown, ...report.unregistered];
		expect(counted.flatMap(({ ids }) => ids)).toHaveLength(items.length);
	});

	it('확인을 마친 것만 링크의 o에 넣고, 받는 쪽은 그것만 저절로 보낸다', () => {
		const link = encodeShare(buildReport(items, data, catalog, checks));
		expect(link).toContain('&o=npm:bad@1.0.0,npm:good@2.0.0&u=');
		const shared = decodeShare(`#${link}`, catalog);
		expect(shared?.incomplete).toBe(false);
		const received = shared?.items ?? [];
		const asked = (list: StackItem[]) => librariesToCheck(list, new Map()).map(({ name }) => name);
		expect(asked(received)).toEqual(['bad', 'good']);
		// 누르면 나머지도 정확한 버전으로 묻는다.
		expect(asked(allowSending(received)).toSorted()).toEqual(asked(allowSending(items)).toSorted());

		const again = buildReport(received, data, catalog, checks);
		expect(names(again)).toEqual(names(buildReport(items, data, catalog, checks)));
		expect(encodeShare(again)).toBe(link);
		expect(isStorable(link)).toBe(true);
	});

	it('확인하기 전에 만든 링크의 것은 저절로 보내지 않는다', () => {
		const link = encodeShare(buildReport(items, data, catalog));
		expect(link).not.toContain('&o=');
		expect(librariesToCheck(decodeShare(`#${link}`, catalog)?.items ?? [], new Map())).toEqual([]);
	});

	it.each([
		['docker:inside/app@1.0.0', 'notLibrary'],
		['runtime:tool@1.0.0', 'notLibrary'],
		['npm:late@latest', 'series'],
		['npm:late@^1.0.0', 'series'],
		['npm:late@1.x', 'series']
	])('손댄 링크의 o에 든 %s는 저절로 보내지 않는다', (text, reason) => {
		const shared = decodeShare(`#v=1&o=${text}&n=1`, catalog);
		expect(librariesToCheck(shared?.items ?? [], new Map())).toEqual([]);
		const { unregistered } = buildReport(shared?.items ?? [], data, catalog);
		expect(unregistered).toMatchObject([{ reason }]);
	});

	it('출처를 모르거나 잘린 o는 읽지 않고 알린다', () => {
		const shared = decodeShare('#v=1&o=npm:good@2.0.0,evil:x@1.0.0,npm:cut@1.0', catalog);
		expect(shared).toMatchObject({ items: [{ name: 'good' }], incomplete: true });
		expect(shared?.items).toHaveLength(1);
	});

	it('링크를 만든 뒤에 등록된 것은 그 제품으로 읽고 OSV에 묻지 않는다', () => {
		const text = '#v=1&o=npm:kit@1.0.0&u=npm:kit@1.1.0~unsupported.1.1.0&n=2';
		const shared = decodeShare(text, catalog);
		expect(names(buildReport(shared?.items ?? [], data, catalog))).toEqual([
			'kit 1.0.0',
			'kit 1.1.0'
		]);
		expect(librariesToCheck(allowSending(shared?.items ?? []), new Map())).toEqual([]);
	});
});

describe('공유 링크', () => {
	const everything = [
		declared('npm', 'kit', '1.0.0', undefined, 'secret/package.json'),
		declared('docker', 'store', '16-alpine', undefined, 'secret/compose.yml'),
		declared('npm', '@scope/other', '^1.0.0 || ~2', { kind: 'open', reason: 'range' }),
		declared('npm', 'kit-server', '3.0.0'),
		declared('npm', 'kit', 'latest', { kind: 'open', reason: 'floating', detail: 'latest' }),
		declared('docker', 'grafana/loki', '3.0.0')
	];

	it('받는 쪽에서 같은 결과가 나오고 파일 이름은 들어가지 않는다', () => {
		const report = reportOf(...everything);
		const link = encodeShare(report);
		expect(link).not.toContain('secret');
		expect(isStorable(link)).toBe(true);
		const shared = decodeShare(`#${link}`, catalog);
		expect(shared?.incomplete).toBe(false);
		const again = buildReport(shared?.items ?? [], data, catalog);
		expect(names(again)).toEqual(names(report));
		const plain = ({ unknown, unregistered }: typeof report) => ({
			unknown: unknown.map(({ name, reason, detail, written, candidates }) => ({
				name,
				reason,
				detail,
				written,
				candidates
			})),
			unregistered: unregistered.map(({ name, source, written }) => ({ name, source, written }))
		});
		expect(plain(again)).toEqual(plain(report));
	});

	it('사내 레지스트리와 저장소에서 바로 받는 것의 이름은 넣지 않는다', () => {
		const link = encodeShare(
			reportOf(
				declared('docker', 'inside.example.com/pay', '1', { kind: 'open', reason: 'registry' }),
				declared('npm', 'hidden', 'git+ssh://git@example.com/hidden', {
					kind: 'open',
					reason: 'direct'
				}),
				declared('npm', 'kit', '1.0.0')
			)
		);
		expect(link).not.toMatch(/inside|hidden|example/);
		expect(decodeShare(`#${link}`, catalog)?.items).toHaveLength(1);
	});

	it('1판 링크를 계속 읽는다', () => {
		const shared = decodeShare('#v=1&s=kit@1.0.0,store@16.1&u=store@16~series.16&n=3', catalog);
		expect(shared?.incomplete).toBe(false);
		const report = buildReport(shared?.items ?? [], data, catalog);
		expect(names(report)).toEqual(['store 16.1', 'kit 1.0.0']);
		expect(report.unknown).toMatchObject([{ reason: 'series', detail: '16' }]);
	});

	it('메신저가 자른 링크에서 끊긴 버전을 다른 버전으로 읽지 않는다', () => {
		expect(decodeShare('#v=1&s=kit@1.0.0,store@16.1', catalog)).toMatchObject({
			items: [{ slug: 'kit' }],
			incomplete: true
		});
		expect(decodeShare('#v=1&s=kit@1.0', catalog)).toBeUndefined();
	});

	it('없는 제품과 없는 버전은 확인 못 함이 된다', () => {
		const shared = decodeShare('#v=1&s=gone@1.0.0,kit@99.0.0&n=2', catalog);
		const { rows, unknown, unregistered } = buildReport(shared?.items ?? [], data, catalog);
		expect(rows).toEqual([]);
		expect(unknown.map(({ reason }) => reason)).toEqual(['unlisted']);
		expect(unregistered).toMatchObject([{ name: 'gone', written: '1.0.0' }]);
	});

	it.each([
		'',
		'#',
		'#v=1',
		'#v=1&n=0',
		'#v=2&n=1&s=kit@1.0.0',
		'#v=1&s=%E0%A4%A&n=1',
		'#v=1&s=<img src=x>@1&n=1',
		'#v=1&s=kit@javascript:alert(1)%22%3E&n=1',
		`#v=1&s=kit@${'1'.repeat(70_000)}&n=1`,
		'#v=1&u=npm:급한 안내입니다@1~range&n=1',
		'#v=1&u=npm:a@1~nothing&n=1',
		'#__proto__=1'
	])('읽을 수 없는 링크 %#', (hash) => {
		expect(decodeShare(hash, catalog)).toBeUndefined();
	});

	it('항목이 한도보다 많은 링크는 한도까지만 읽는다', () => {
		const many = Array.from({ length: 700 }, (_, index) => `a${index}@1`).join(',');
		const shared = decodeShare(`#v=1&s=${many}&n=700`, catalog);
		expect([shared?.items.length, shared?.incomplete]).toEqual([500, true]);
	});
});
