import { afterEach, describe, expect, it, vi } from 'vitest';
import { libraryKey, type Library } from './libraries.ts';
import { checkLibraries, readRecord } from './osv.ts';

type Body = {
	queries?: {
		package: { name: string; ecosystem: string };
		version: string;
		page_token?: string;
	}[];
	requests?: { versionKey: { system: string; name: string; version: string } }[];
};

type Server = {
	/** `이름@버전`마다 걸린 번호. 배열이 여럿이면 쪽을 나눠 준다. */
	ids?: Record<string, string[][]>;
	records?: Record<string, object>;
	/** 공개된 `이름@버전`. */
	published?: string[];
	/** 이 글자가 든 주소는 실패한다. */
	down?: string;
};

const npm = (name: string, version = '1.0.0'): Library => ({ source: 'npm', name, version });

const record = (id: string, name: string, more: object = {}) => ({
	id,
	summary: `${id} title`,
	details: `${id} details.`,
	published: '2026-01-02T00:00:00Z',
	database_specific: { severity: 'HIGH' },
	affected: [
		{
			package: { name, ecosystem: 'npm' },
			ranges: [{ type: 'SEMVER', events: [{ introduced: '0' }, { fixed: '1.2.0' }] }]
		}
	],
	...more
});

function serve({ ids = {}, records = {}, published = [], down }: Server) {
	const sent: { url: string; body?: Body }[] = [];
	const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
	vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
		const body = init.body ? (JSON.parse(String(init.body)) as Body) : undefined;
		sent.push({ url: input, body });
		if (down && input.includes(down)) return reply({}, 503);
		if (input.endsWith('/querybatch')) {
			return reply({
				results: body?.queries?.map(({ package: { name }, version, page_token }) => {
					const pages = ids[`${name}@${version}`] ?? [];
					const page = Number(page_token ?? 0);
					return {
						...(pages[page] ? { vulns: pages[page].map((id) => ({ id })) } : {}),
						...(page + 1 < pages.length ? { next_page_token: String(page + 1) } : {})
					};
				})
			});
		}
		if (input.includes('/vulns/')) {
			const found = records[decodeURIComponent(input.split('/').at(-1) ?? '')];
			return found ? reply(found) : reply({}, 404);
		}
		if (input.includes('packagist.org')) {
			const name = input.split('/packages/')[1].replace('.json', '');
			const versions = published.filter((each) => each.startsWith(`${name}@`));
			if (!versions.length) return reply({}, 404);
			return reply({
				package: { versions: Object.fromEntries(versions.map((each) => [each.split('@')[1], {}])) }
			});
		}
		// deps.dev는 표기만 다른 같은 버전을 함께 물으면 모두 먼저 물은 표기로 적어 답한다.
		const plain = ({ versionKey: { name, version } }: { versionKey: Record<string, string> }) =>
			`${name}@${version.replace(/(?:\.0)+$/, '')}`;
		return reply({
			responses: body?.requests?.map((request, _index, all) => ({
				request:
					request.versionKey.system === 'PYPI'
						? all.find((each) => plain(each) === plain(request))
						: request,
				...(published.includes(`${request.versionKey.name}@${request.versionKey.version}`)
					? { version: request }
					: {})
			}))
		});
	});
	return sent;
}

const check = async (library: Library) =>
	(await checkLibraries([library])).get(libraryKey(library));

afterEach(() => vi.unstubAllGlobals());

describe('checkLibraries', () => {
	it('같은 취약점의 여러 번호는 한 건으로 세고, 철회된 것은 뺀다', async () => {
		serve({
			ids: { 'a@1.0.0': [['GHSA-1', 'RUSTSEC-1', 'GHSA-2', 'GHSA-3']] },
			records: {
				'GHSA-1': record('GHSA-1', 'a', { aliases: ['CVE-2026-1'] }),
				'RUSTSEC-1': record('RUSTSEC-1', 'a', { aliases: ['CVE-2026-1', 'GHSA-1'] }),
				'GHSA-2': record('GHSA-2', 'a', { withdrawn: '2026-02-01T00:00:00Z' }),
				'GHSA-3': record('GHSA-3', 'a')
			}
		});
		const found = await check(npm('a'));
		expect(found).toMatchObject({ status: 'affected', safe: '1.2.0' });
		expect(found?.status === 'affected' && found.vulnerabilities.map(({ id }) => id)).toEqual([
			'CVE-2026-1',
			'GHSA-3'
		]);
	});

	it('쪽이 나뉜 답을 끝까지 받는다', async () => {
		const sent = serve({
			ids: { 'a@1.0.0': [['GHSA-1'], ['GHSA-2'], ['GHSA-3']] },
			records: Object.fromEntries(['GHSA-1', 'GHSA-2', 'GHSA-3'].map((id) => [id, record(id, 'a')]))
		});
		const found = await check(npm('a'));
		expect(found?.status === 'affected' && found.vulnerabilities).toHaveLength(3);
		const pages = sent.flatMap(({ body }) =>
			(body?.queries ?? []).filter(({ version }) => version === '1.0.0')
		);
		expect(pages.map(({ page_token }) => page_token)).toEqual([undefined, '1', '2']);
	});

	it('빈 답은 공개된 버전일 때만 취약점이 없다고 한다', async () => {
		serve({ published: ['b@1.0.0', 'one/php@v2.0.0'] });
		const php = (name: string): Library => ({ source: 'packagist', name, version: '2.0.0' });
		expect(await check(npm('b'))).toEqual({ status: 'clean' });
		expect(await check(npm('in-house'))).toEqual({ status: 'unlisted' });
		expect(await check(php('one/php'))).toEqual({ status: 'clean' });
		expect(await check(php('in/house'))).toEqual({ status: 'unlisted' });
	});

	it('자리가 모자란 버전은 배포한 표기로도 찾는다', async () => {
		serve({ published: ['a@7.1.0', 'b@7', 'one/php@3.0.0'] });
		const library = (source: Library['source'], name: string, version: string): Library => ({
			source,
			name,
			version
		});
		expect(await check(library('rubygems', 'a', '7.1'))).toEqual({ status: 'clean' });
		expect(await check(library('pypi', 'b', '7'))).toEqual({ status: 'clean' });
		expect(await check(library('packagist', 'one/php', '3.0'))).toEqual({ status: 'clean' });
		expect(await check(library('maven', 'a:a', '7.1'))).toEqual({ status: 'unlisted' });

		serve({ published: ['b@7.0.0'] });
		const both = await checkLibraries([library('pypi', 'b', '7.0'), library('pypi', 'b', '7.0.0')]);
		expect([...both.values()]).toEqual([{ status: 'clean' }, { status: 'clean' }]);
	});

	it.each(['querybatch', 'GHSA-2', 'deps.dev'])(
		'%s의 답을 받지 못하면 확인하지 못한 것이다',
		async (down) => {
			serve({
				ids: { 'a@1.0.0': [['GHSA-1', 'GHSA-2']] },
				records: { 'GHSA-1': record('GHSA-1', 'a'), 'GHSA-2': record('GHSA-2', 'a') },
				published: ['b@1.0.0'],
				down
			});
			expect(await check(npm(down === 'deps.dev' ? 'b' : 'a'))).toEqual({ status: 'failed' });
		}
	);

	it('질문보다 답이 적거나 모양이 다르면 확인하지 못한 것이다', async () => {
		for (const results of [[], [null], [{ vulns: 'x' }], [{ vulns: [{ id: '../../x' }] }], 'x']) {
			vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ results })));
			expect(await check(npm('a'))).toEqual({ status: 'failed' });
		}
	});

	it('고친 버전에도 취약점이 있으면 그다음을 보고, 확인하지 못하면 권장 버전을 비운다', async () => {
		const until = (fixed: string | undefined, introduced = '0') => ({
			affected: [
				{
					package: { name: 'a', ecosystem: 'npm' },
					ranges: [{ type: 'SEMVER', events: [{ introduced }, ...(fixed ? [{ fixed }] : [])] }]
				}
			]
		});
		const records = {
			'GHSA-1': record('GHSA-1', 'a', until('1.2.0')),
			'GHSA-2': record('GHSA-2', 'a', until('1.3.0', '1.2.0'))
		};
		serve({ ids: { 'a@1.0.0': [['GHSA-1']], 'a@1.2.0': [['GHSA-2']] }, records });
		expect(await check(npm('a'))).toMatchObject({ safe: '1.3.0' });

		serve({
			ids: { 'a@1.0.0': [['GHSA-1']] },
			records: { 'GHSA-1': record('GHSA-1', 'a', until('2.0.1')) }
		});
		const upper = await check(npm('a'));
		expect(upper).toMatchObject({ saferLine: '2.0.1' });
		expect(upper).not.toHaveProperty('safe');

		serve({
			ids: { 'a@1.0.0': [['GHSA-1']] },
			records: { 'GHSA-1': record('GHSA-1', 'a', until(undefined)) }
		});
		expect(await check(npm('a'))).not.toHaveProperty('safe');

		serve({
			ids: { 'a@1.0.0': [['GHSA-1']] },
			records: { 'GHSA-1': record('GHSA-1', 'a', until('2.0.0-beta.1')) }
		});
		expect(await check(npm('a'))).not.toHaveProperty('saferLine');
	});

	it('받아 둔 취약점은 고쳐진 것만 다시 받는다', async () => {
		const sent = serve({
			ids: { 'a@1.0.0': [['GHSA-1', 'GHSA-2']] },
			records: { 'GHSA-1': record('GHSA-1', 'a'), 'GHSA-2': record('GHSA-2', 'a') }
		});
		const records = new Map();
		await checkLibraries([npm('a')], records);
		records.get('GHSA-2').modified = '2026-01-01T00:00:00Z';
		sent.length = 0;
		const again = await checkLibraries([npm('a')], records);
		expect(again.get(libraryKey(npm('a')))).toMatchObject({ status: 'affected', safe: '1.2.0' });
		expect(sent.map(({ url }) => url).filter((url) => url.includes('/vulns/'))).toEqual([
			expect.stringContaining('GHSA-2')
		]);
	});

	it('출처에 심각도와 점수가 없으면 채우지 않는다', async () => {
		serve({
			ids: { 'a@1.0.0': [['GO-2026-1']] },
			records: { 'GO-2026-1': record('GO-2026-1', 'a', { database_specific: {} }) }
		});
		const found = await check(npm('a'));
		expect(found?.status === 'affected' && found.vulnerabilities).toMatchObject([
			{ severity: 'unknown', cvss: undefined, epss: undefined }
		]);
	});
});

describe('readRecord', () => {
	it('달라고 한 번호의 기록만 읽고, 쓸 수 없는 링크와 번호는 버린다', () => {
		const written = {
			id: 'GHSA-1',
			summary: 7,
			published: 'yesterday',
			aliases: ['CVE-2026-1', '"><script>', 3],
			references: [
				{ type: 'WEB', url: 'javascript:alert(1)' },
				{ type: 'WEB', url: 'https://example.com/a' },
				{ type: 'WEB', url: 'https://' },
				null
			],
			affected: 'x'
		};
		expect(readRecord(written, 'GHSA-1')).toMatchObject({
			summary: undefined,
			published: undefined,
			aliases: ['CVE-2026-1'],
			references: [{ type: 'WEB', url: 'https://example.com/a' }],
			affected: []
		});
		expect(readRecord(written, 'GHSA-2')).toBeUndefined();
		expect(readRecord(null, 'GHSA-2')).toBeUndefined();
	});
});
