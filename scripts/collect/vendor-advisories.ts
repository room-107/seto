import { inInterval } from '#lib/judge/affected.ts';
import { toCveIntervals } from '#lib/judge/cve-record.ts';
import { compareWithoutBuild } from '#lib/versions/jdk.ts';
import { cvesFixedAfter, namesNoRuntimeVersion, type DotnetRelease } from '#lib/judge/dotnet.ts';
import { pep440Scheme } from '#lib/versions/pep440.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import { fetchRecord } from './cve-list.ts';
import { githubHeaders, request, requestJson } from './http.ts';
import { searchNvd } from './nvd.ts';
import { isNodeAffected, loadNodeCore } from './node-core.ts';
import { loadOracleJava } from './oracle-java.ts';
import { isRubyAffected, loadRubyAdvisories } from './ruby-advisories.ts';
import { loadRustsecAdvisories } from './rustsec.ts';

/**
 * 제조사 보안 공지가 그 버전에 해당한다고 적은 CVE. 수집한 표를 검증하는 데만 쓴다.
 * 공지의 형식이 제품마다 달라서 제품별로 읽는다. 읽는 방법이 없는 제품은 오류를 낸다.
 */

type Reader = (version: string, scheme: VersionScheme) => Promise<string[]>;

const text = async (url: string) => (await request(url)).text();
const plain = (html: string) =>
	html
		.replace(/<[^>]+>/g, ' ')
		.replace(/&[a-z]+;/g, ' ')
		.replace(/\s+/g, ' ');
const CVE = /CVE-\d{4}-\d+/;

/** https://www.postgresql.org/support/security/17/ 의 표: 번호, 영향 계열, 계열별 수정 버전 */
const postgresql: Reader = async (version, scheme) => {
	const line = scheme.line(version);
	const html = await text(`https://www.postgresql.org/support/security/${line}/`);
	const affected: string[] = [];
	for (const [, row] of html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
		const cells = [...row.matchAll(/<td>([\s\S]*?)<\/td>/g)].map(([, cell]) => plain(cell).trim());
		const id = CVE.exec(cells[0] ?? '')?.[0];
		if (!id || cells.length < 3) continue;
		if (!cells[1].split(',').some((series) => series.trim() === line)) continue;
		const fixed = cells[2]
			.split(',')
			.map((candidate) => scheme.normalize(candidate.trim()))
			.find((candidate) => candidate !== undefined && scheme.line(candidate) === line);
		if (!fixed || scheme.compare(version, fixed) < 0) affected.push(id);
	}
	return affected;
};

/** https://nginx.org/en/security_advisories.html 의 항목: `Not vulnerable: 1.27.4+, 1.26.3+ Vulnerable: 1.5.6-1.27.3` */
const nginx: Reader = async (version, scheme) => {
	const page = plain(await text('https://nginx.org/en/security_advisories.html'));
	const affected: string[] = [];
	const pattern = /(CVE-\d{4}-\d+)[^:]*?Not vulnerable:([^:]*?)Vulnerable:\s*([\d.,\s-]+)/g;
	for (const [, id, notVulnerable, vulnerable] of page.matchAll(pattern)) {
		const inRange = vulnerable.split(',').some((range) => {
			const [from, to = from] = range.trim().split('-').map((part) => scheme.normalize(part.trim()));
			return from && to && inInterval(version, { introduced: from, lastAffected: to }, scheme);
		});
		const fixes = [...notVulnerable.matchAll(/([\d.]+)\+/g)]
			.map(([, fix]) => scheme.normalize(fix))
			.filter((fix) => fix !== undefined);
		const fixedHere = fixes.some(
			(fix) => scheme.line(fix) === scheme.line(version) && scheme.compare(version, fix) >= 0
		);
		if (inRange && !fixedHere) affected.push(id);
	}
	return affected;
};

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const CPU_FIRST_YEAR = new Date().getFullYear() - 2;
let cpuRows: Promise<{ id: string; versions: string }[]> | undefined;

/**
 * Oracle 보안 공지(Critical Patch Update)의 MySQL 표.
 * 마지막 칸이 `MySQL Server: 8.4.0-8.4.12, 9.7.0-9.7.3; MySQL Cluster: ...` 또는 `8.0.42 and prior` 꼴이다.
 */
async function loadCpuRows() {
	const pages: string[] = [];
	for (let year = CPU_FIRST_YEAR; year <= new Date().getFullYear(); year++) {
		// 분기 공지(1, 4, 7, 10월)는 cpu, 그 사이 달의 공지는 cspu로 시작한다. 없는 달은 건너뛴다.
		MONTHS.forEach((month, index) => pages.push(`${index % 3 === 0 ? 'cpu' : 'cspu'}${month}${year}`));
	}
	const htmls = await Promise.all(
		pages.map((page) => text(`https://www.oracle.com/security-alerts/${page}.html`).catch(() => ''))
	);
	if (htmls.every((html) => html === '')) throw new Error('Oracle 보안 공지를 하나도 받지 못했다');
	return htmls.flatMap((html) =>
		[...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].flatMap(([, row]) => {
			const cells = [...row.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(([, cell]) =>
				plain(cell).trim()
			);
			const id = CVE.exec(cells[0] ?? '')?.[0];
			if (!id || !cells[1]?.includes('MySQL Server')) return [];
			const last = cells.findLast((cell) => cell !== '') ?? '';
			const server = /MySQL Server:([^;]*)/.exec(last)?.[1] ?? (last.includes(':') ? '' : last);
			return [{ id, versions: server }];
		})
	);
}

const mysql: Reader = async (version, scheme) => {
	cpuRows ??= loadCpuRows();
	const affected = new Set<string>();
	for (const { id, versions } of await cpuRows) {
		const entries = versions
			.split(',')
			.map((entry) => ({ version: entry.trim(), status: 'affected' }))
			.filter((entry) => entry.version);
		const { intervals } = toCveIntervals(entries, scheme);
		if (intervals.some((interval) => inInterval(version, interval, scheme))) affected.add(id);
	}
	return [...affected];
};

type GithubAdvisory = {
	cve_id: string | null;
	html_url: string;
	withdrawn_at: string | null;
	vulnerabilities:
		| { package: { name: string | null } | null; vulnerable_version_range: string | null }[]
		| null;
};

const repositoryAdvisories = new Map<string, Promise<GithubAdvisory[]>>();

/** 저장소가 GitHub에 올린 보안 공지 전부. */
export function loadRepositoryAdvisories(repository: string): Promise<GithubAdvisory[]> {
	let loading = repositoryAdvisories.get(repository);
	if (!loading) {
		loading = (async () => {
			const all: GithubAdvisory[] = [];
			for (let page = 1; ; page++) {
				const url = `https://api.github.com/repos/${repository}/security-advisories?per_page=100&page=${page}`;
				const batch = (await (await request(url, { headers: githubHeaders })).json()) as GithubAdvisory[];
				all.push(...batch);
				if (batch.length < 100) return all;
			}
		})();
		repositoryAdvisories.set(repository, loading);
	}
	return loading;
}

/**
 * GitHub 보안 공지의 범위는 `< 8.2.37` 또는 `>= 8.3.0, < 8.3.38` 꼴이다.
 * CVE 기록과 따로 적은 글이라 서로 맞춰 볼 수 있다.
 */
const githubRepository =
	(repository: string): Reader =>
	async (version, scheme) => {
		const affected = new Set<string>();
		for (const advisory of await loadRepositoryAdvisories(repository)) {
			if (!advisory.cve_id || advisory.withdrawn_at) continue;
			const entries = (advisory.vulnerabilities ?? [])
				.map((item) => ({ version: item.vulnerable_version_range ?? '', status: 'affected' }))
				.filter((entry) => entry.version);
			const { intervals } = toCveIntervals(entries, scheme);
			if (intervals.some((interval) => inInterval(version, interval, scheme))) {
				affected.add(advisory.cve_id);
			}
		}
		return [...affected];
	};

type GithubFile = { name: string; path: string };

/** GitHub 저장소의 한 폴더에 든 파일. */
async function listRepositoryFiles(repository: string, folder: string): Promise<GithubFile[]> {
	const url = `https://api.github.com/repos/${repository}/contents/${folder}`;
	return (await (await request(url, { headers: githubHeaders })).json()) as GithubFile[];
}

/**
 * Ruby는 표와 같은 목록(ruby-advisory-db)을 다시 읽는다. 다른 정답지가 없어서, 목록의 조건을
 * 버전마다 직접 풀어 표를 만들 때의 범위 계산이 틀리지 않았는지만 본다.
 */
const ruby: Reader = async (version, scheme) => [
	...new Set(
		(await loadRubyAdvisories())
			.filter((advisory) => isRubyAffected(version, advisory, scheme))
			.map((advisory) => advisory.id)
	)
];

let rustIds: Set<string> | undefined;

/**
 * Rust는 RustSec(옛 항목)과 rust-lang/rust의 GitHub 보안 공지(새 항목)를 합쳐 본다. 표의 상한은 CVE
 * 기록과 NVD에서 오므로 따로 확인된다. 시작 버전은 표도 RustSec에서 가져와 독립된 확인이 아니다.
 * cargo 항목은 대상이 아니라 뺀다.
 */
const rust: Reader = async (version, scheme) => {
	const advisories = await loadRustsecAdvisories();
	const repository = await loadRepositoryAdvisories('rust-lang/rust');
	const cargo = new Set(advisories.filter((item) => item.package === 'cargo').map((item) => item.id));
	rustIds = new Set([
		...advisories.map((item) => item.id),
		...repository.flatMap((item) => item.cve_id ?? [])
	]);
	const affected = [
		...advisories
			.filter((item) => isRubyAffected(version, { ...item, aliases: [], title: '', date: '' }, scheme))
			.map((advisory) => advisory.id),
		...(await githubRepository('rust-lang/rust')(version, scheme))
	];
	return [...new Set(affected)].filter((id) => !cargo.has(id));
};

type PsfAdvisory = { aliases?: string[]; withdrawn?: string };
type CveAffected = {
	containers: {
		cna: { affected?: { product?: string; versions?: { version?: string; lessThan?: string; status?: string }[] }[] };
	};
};

const cveRecordUrl = (id: string) => {
	const [, year, number] = id.split('-');
	return `https://raw.githubusercontent.com/CVEProject/cvelistV5/main/cves/${year}/${number.slice(0, -3) || '0'}xxx/${id}.json`;
};

let pythonAdvisories: Promise<{ id: string; ranges: { from?: string; below: string }[] }[]> | undefined;

/**
 * Python 보안 대응팀의 공지 목록(PSF-연도-번호)에 든 CVE마다, CVE 기록의 범위를 PEP 440 순서로 직접 푼다.
 * 표는 번호를 NVD에서 찾고 시험판 표시를 떼어 범위를 읽으므로, 번호 목록과 범위 계산을 둘 다 다른 길로 확인한다.
 */
const python: Reader = async (version) => {
	pythonAdvisories ??= (async () => {
		const files = await listRepositoryFiles('psf/advisory-database', 'advisories/python');
		const ids = new Set<string>();
		await Promise.all(
			files
				.filter((file) => file.name.endsWith('.json'))
				.map(async (file) => {
					const advisory = JSON.parse(
						await text(`https://raw.githubusercontent.com/psf/advisory-database/main/${file.path}`)
					) as PsfAdvisory;
					if (advisory.withdrawn) return;
					for (const alias of advisory.aliases ?? []) if (alias.startsWith('CVE-')) ids.add(alias);
				})
		);
		return Promise.all(
			[...ids].map(async (id) => {
				const record = JSON.parse(await text(cveRecordUrl(id)).catch(() => '{}')) as Partial<CveAffected>;
				const ranges = (record.containers?.cna.affected ?? [])
					.filter((entry) => entry.product?.toLowerCase() === 'cpython')
					.flatMap((entry) => entry.versions ?? [])
					.filter((entry) => entry.status === 'affected' && entry.lessThan)
					.map((entry) => ({
						from: entry.version && entry.version !== '0' ? pep440Scheme.normalize(entry.version) : undefined,
						below: pep440Scheme.normalize(entry.lessThan as string)
					}))
					.filter((range): range is { from: string | undefined; below: string } => range.below !== undefined);
				return { id, ranges };
			})
		);
	})();
	const target = pep440Scheme.normalize(version);
	if (!target) return [];
	return (await pythonAdvisories)
		.filter(({ ranges }) =>
			ranges.some(
				({ from, below }) =>
					(from === undefined || pep440Scheme.compare(target, from) >= 0) &&
					pep440Scheme.compare(target, below) < 0
			)
		)
		.map(({ id }) => id);
};

/**
 * Node.js는 표와 같은 목록을 다시 읽는다. 다른 정답지가 없어서, 목록의 표기를 버전마다 직접 풀어
 * 표를 만들 때의 범위 계산이 틀리지 않았는지만 본다.
 */
const nodeCore: Reader = async (version) => [
	...new Set(
		(await loadNodeCore())
			.filter((entry) => isNodeAffected(version, entry))
			.flatMap((entry) => entry.cve ?? [])
	)
];

/**
 * 표는 OpenJDK 공지로 만들고, 여기서는 Oracle이 낸 CVE 기록을 본다. 기록은 계열마다
 * 마지막으로 해당하는 버전을 적는다.
 */
const java: Reader = async (version, scheme) =>
	(await loadOracleJava())
		.filter(({ bounds }) => {
			const bound = bounds[scheme.line(version)];
			return bound !== undefined && compareWithoutBuild(version, bound) <= 0;
		})
		.map(({ id }) => id);
const DOTNET_INDEX =
	'https://dotnetcli.blob.core.windows.net/dotnet/release-metadata/releases-index.json';

let dotnetChannels: Promise<{ version: string; releases: DotnetRelease[] }[]> | undefined;

async function loadDotnetChannels() {
	const index = await requestJson<{
		'releases-index': { 'channel-version': string; 'releases.json': string }[];
	}>(DOTNET_INDEX);
	return Promise.all(
		index['releases-index'].map(async (channel) => ({
			version: channel['channel-version'],
			releases: (await requestJson<{ releases: DotnetRelease[] }>(channel['releases.json']))
				.releases
		}))
	);
}

/**
 * .NET 릴리스 메타데이터는 릴리스마다 그 릴리스가 고친 CVE를 적는다. 버전 X는 같은 계열에서
 * X보다 뒤에 나온 릴리스가 고친 CVE에 걸린다. CVE 기록의 범위와 따로 만드는 목록이라 서로 맞춰 볼 수 있다.
 */
const dotnet: Reader = async (version, scheme) => {
	dotnetChannels ??= loadDotnetChannels();
	const channel = (await dotnetChannels).find(
		(item) => scheme.line(item.version) === scheme.line(version)
	);
	const ids = channel && cvesFixedAfter(channel.releases, version);
	if (!ids) throw new Error(`.NET ${version}: 릴리스 메타데이터에 없는 버전이다`);
	return ids;
};

/**
 * 릴리스 하나에 런타임, SDK, NuGet 패키지가 같이 나가고 cve-list에는 셋이 섞여 있다. 제조사의
 * CVE 기록이 그 계열의 런타임 버전을 적지 않은 번호는 런타임 표의 대상이 아니다. 다른 기관이 낸 번호
 * (MessagePack 같은 외부 패키지)는 NVD도 .NET으로 보지 않을 때만 대상이 아니다.
 */
export async function isOutsideAdvisoryScope(
	name: string,
	id: string,
	line: string,
	scheme: VersionScheme
): Promise<boolean> {
	if (name !== '.NET') return false;
	const record = await fetchRecord(id);
	if (!record || !namesNoRuntimeVersion(record.containers.cna.affected ?? [], line, scheme)) return false;
	if (record.cveMetadata.assignerShortName === 'microsoft') return true;
	const [nvd] = await searchNvd({ cveId: id });
	const matches = (nvd?.configurations ?? [])
		.flatMap((configuration) => configuration.nodes)
		.flatMap((node) => node.cpeMatch ?? []);
	return !matches.some((match) => /:microsoft:(\.net|\.net_core|asp\.net_core):/.test(match.criteria));
}

const READERS: Record<string, Reader> = {
	'.NET': dotnet,
	PostgreSQL: postgresql,
	nginx,
	MySQL: mysql,
	PHP: githubRepository('php/php-src'),
	'Node.js': nodeCore,
	Ruby: ruby,
	Python: python,
	Rust: rust,
	Java: java
};

/**
 * 공지 목록에 올라 있는 CVE 번호. 목록이 CVE 공개보다 늦게 채워지는 제품에서,
 * 표에만 있는 번호가 아직 목록에 없는 것인지 가리는 데 쓴다. 목록을 알 수 없는 제품은 undefined다.
 */
export async function knownVendorIds(name: string): Promise<Set<string> | undefined> {
	if (name === 'Python' && pythonAdvisories) {
		return new Set((await pythonAdvisories).map(({ id }) => id));
	}
	if (name === 'Rust') return rustIds;
	// JDK에 같이 든 라이브러리(libpng, Little CMS)의 취약점은 Oracle이 번호를 내지 않아 Oracle 기록에 없다.
	if (name === 'Java') return new Set((await loadOracleJava()).map(({ id }) => id));
	if (name === '.NET' && dotnetChannels) {
		return new Set(
			(await dotnetChannels)
				.flatMap(({ releases }) => releases)
				.flatMap((release) => release['cve-list'] ?? [])
				.map((item) => item['cve-id'].trim())
		);
	}
	return undefined;
}

export function queryVendorAdvisories(
	name: string,
	version: string,
	scheme: VersionScheme
): Promise<string[]> {
	const reader = READERS[name];
	if (!reader) throw new Error(`${name}: 제조사 공지를 자동으로 대조하는 방법이 없다`);
	return reader(version, scheme);
}
