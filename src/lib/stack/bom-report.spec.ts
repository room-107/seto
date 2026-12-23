import { describe, expect, it } from 'vitest';
import type { PackageData, Vulnerability } from '#lib/data/types.ts';
import { buildBomReport, splitBom } from './bom-report.ts';
import type { StackCatalog } from './catalog.ts';
import { libraryKey, type LibraryCheck } from './libraries.ts';

const vulnerability = (id: string): Vulnerability => ({
	id,
	sourceId: id,
	aliases: [],
	title: id,
	severity: 'high',
	published: '2026-01-01',
	intervals: [],
	links: []
});

const catalog: Pick<StackCatalog, 'products' | 'names' | 'members'> = {
	products: [
		{ slug: 'spring-framework', name: 'Spring Framework', ecosystem: 'maven', role: 'backend', latest: '6' },
		{ slug: 'tomcat', name: 'Apache Tomcat', ecosystem: 'db', role: 'infra', latest: '10' }
	],
	// 이름표는 설정(stack.config.ts)의 실제 이름과 같다.
	names: {
		maven: {
			'org.springframework:spring-core': 'spring-framework',
			'org.springframework:spring-web': 'spring-framework',
			'org.springframework:spring-tx': 'spring-framework',
			'org.apache.tomcat.embed:tomcat-embed-core': 'tomcat'
		}
	},
	members: { maven: { 'org.springframework:spring-web': 'spring-framework' } }
};

const contents = (entries: Record<string, string>) =>
	new Map(Object.entries(entries).map(([name, version]) => [name, { version }]));

const split = (entries: Record<string, string>) => splitBom(contents(entries), catalog);

const productData = (slug: string, version: string): PackageData => ({
	ecosystem: 'maven',
	slug,
	name: slug,
	versions: [{ version, released: '2026-01-01', line: version.split('.')[0], vulns: [] }],
	vulnerabilities: [],
	related: []
});

const affected = (ids: string[], safe?: string): LibraryCheck => ({
	status: 'affected',
	vulnerabilities: ids.map(vulnerability),
	...(safe ? { safe } : {})
});
const clean: LibraryCheck = { status: 'clean' };

/** `이름@버전`마다의 답. */
const checksOf = (answers: Record<string, LibraryCheck>) =>
	new Map(
		Object.entries(answers).map(([key, check]) => {
			const [name, version] = key.split('@');
			return [libraryKey({ source: 'maven', name, version }), check];
		})
	);

const report = (entries: Record<string, string>, answers: Record<string, LibraryCheck>) => {
	const parts = split(entries);
	const data = new Map(
		parts.products.map(({ slug = '', written }) => [slug, productData(slug, written)])
	);
	return buildBomReport(parts, data, catalog, checksOf(answers));
};

const shown = ({ rows }: ReturnType<typeof report>) =>
	rows.map(({ name, version, vulnerabilities }) => `${name} ${version} ${vulnerabilities.length}`);

describe('splitBom', () => {
	it('본체와 그 표에 든 모듈은 제품으로 판정하고, 표에 없는 모듈은 따로 묻는다', () => {
		const { products, libraries } = split({
			'org.springframework:spring-core': '6.2.7',
			'org.springframework:spring-web': '6.2.7',
			'org.springframework:spring-tx': '6.2.7',
			'org.apache.tomcat.embed:tomcat-embed-core': '10.1.41'
		});
		expect(products.map(({ slug, written }) => [slug, written])).toEqual([
			['spring-framework', '6.2.7'],
			['tomcat', '10.1.41']
		]);
		expect(libraries.map(({ name }) => name)).toEqual(['org.springframework:spring-tx']);
	});

	it('모듈의 버전이 본체와 다르면 본체의 표로 판정하지 않는다', () => {
		const { products, libraries } = split({
			'org.springframework:spring-core': '6.2.7',
			'org.springframework:spring-web': '6.2.6'
		});
		expect(products.map(({ written }) => written)).toEqual(['6.2.7']);
		expect(libraries).toEqual([
			{ source: 'maven', name: 'org.springframework:spring-web', version: '6.2.6' }
		]);
	});
});

describe('buildBomReport', () => {
	it('그룹과 버전이 같은 것은 한 줄이고, 취약점이 있으면 걸린 아티팩트만 적어 앞에 둔다', () => {
		const result = report(
			{ 'a:one': '1', 'a:two': '1', 'a:old': '0', 'b:one': '1', 'b:two': '1', 'c:one': '1', 'c:two': '1', 'c:three': '1' },
			{
				'a:one@1': clean,
				'a:two@1': clean,
				'a:old@0': clean,
				'b:one@1': affected(['CVE-1']),
				'b:two@1': clean,
				'c:one@1': affected(['CVE-1', 'CVE-2']),
				'c:two@1': affected(['CVE-2']),
				'c:three@1': clean
			}
		);
		expect(shown(result)).toEqual(['c:* 1 2', 'b:one 1 1', 'a:* 1 0', 'a:old 0 0']);
		const [row] = result.rows;
		expect('packages' in row && row.packages?.get('CVE-2')).toBe('c:one, c:two');
	});

	it('답을 받지 못한 것이 섞이면 취약점이 없다고 적지 않고 확인 못 함에 넣는다', () => {
		const result = report(
			{ 'a:one': '1', 'a:two': '1', 'b:one': '1' },
			{ 'a:one@1': clean, 'a:two@1': { status: 'failed' } }
		);
		expect(result.rows).toEqual([]);
		// b:one은 아직 묻는 중이다.
		expect(result.unchecked.map(({ name, reason }) => [name, reason])).toEqual([['a:two', 'failed']]);
	});

	it('공개되지 않은 아티팩트는 묶음에서 빼고 따로 알린다', () => {
		const result = report(
			{ 'a:one': '1', 'a:docs': '1' },
			{ 'a:one@1': clean, 'a:docs@1': { status: 'unlisted' } }
		);
		expect(shown(result)).toEqual(['a:one 1 0']);
		expect(result.unchecked.map(({ name, reason }) => [name, reason])).toEqual([
			['a:docs', 'unpublished']
		]);
	});

	it('같은 번호의 제품 줄이 있으면 취약점이 없는 나머지 모듈의 줄은 만들지 않는다', () => {
		const bom = { 'org.springframework:spring-core': '6.2.7', 'org.springframework:spring-tx': '6.2.7' };
		expect(shown(report(bom, { 'org.springframework:spring-tx@6.2.7': clean }))).toEqual([
			'Spring Framework 6.2.7 0'
		]);
		expect(
			shown(report(bom, { 'org.springframework:spring-tx@6.2.7': affected(['CVE-1']) }))
		).toEqual(['org.springframework:spring-tx 6.2.7 1', 'Spring Framework 6.2.7 0']);
	});

	it('묶은 아티팩트가 모두 깨끗하다고 확인한 버전만 권한다', () => {
		const bom = { 'a:one': '1.0', 'a:two': '1.0' };
		const first = { 'a:one@1.0': affected(['CVE-1'], '1.2'), 'a:two@1.0': affected(['CVE-2'], '1.1') };
		const asked = report(bom, first);
		expect(asked.rows[0]).not.toHaveProperty('safe');
		expect(asked.ask).toEqual([{ source: 'maven', name: 'a:two', version: '1.2' }]);

		expect(report(bom, { ...first, 'a:two@1.2': clean })).toMatchObject({
			ask: [],
			rows: [{ safe: '1.2' }]
		});
		// 그 버전에 다른 취약점이 있으면 그것을 고친 버전을 이어서 본다.
		expect(report(bom, { ...first, 'a:two@1.2': affected(['CVE-3'], '2.0') }).ask).toEqual([
			{ source: 'maven', name: 'a:one', version: '2.0' }
		]);
		expect(
			report(bom, { ...first, 'a:two@1.2': affected(['CVE-3'], '2.0'), 'a:one@2.0': clean }).rows[0]
		).toMatchObject({ saferLine: '2.0' });
		const unknown = report(bom, { ...first, 'a:two@1.2': { status: 'failed' } });
		expect(unknown.ask).toEqual([]);
		expect(unknown.rows[0]).not.toHaveProperty('safe');
	});

	it('고친 버전이 없는 취약점이 섞이면 권하지 않는다', () => {
		const result = report(
			{ 'a:one': '1.0', 'a:two': '1.0' },
			{ 'a:one@1.0': affected(['CVE-1'], '1.2'), 'a:two@1.0': affected(['CVE-2']) }
		);
		expect(result.ask).toEqual([]);
		expect(result.rows[0]).not.toHaveProperty('safe');
	});
});
