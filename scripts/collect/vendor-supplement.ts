import type { Interval, KnownSeverity, Vulnerability } from '#lib/data/types.ts';
import { toCveIntervals, type CveVersion } from '#lib/judge/cve-record.ts';
import { refersToPackage } from '#lib/judge/package-url.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import type { Target, VendorSource } from '../../seto.config.ts';
import { fetchRecord } from './cve-list.ts';
import { scoreVectors } from './cvss.ts';
import type { EpssScores } from './epss.ts';
import { loadRepositoryAdvisories, type GithubAdvisory } from './github-advisories.ts';
import { searchNvd } from './nvd.ts';
import { loadSpringAdvisories, loadSpringText, type SpringAdvisory } from './spring-advisories.ts';
import { excerpt } from './text.ts';
import { toUnreviewed } from './unreviewed.ts';

/**
 * 제조사가 이미 공개했는데 출처(OSV, GitHub Advisory Database)에는 아직 없는 취약점.
 * 대상 설정의 vendor에 적은 곳만 읽는다. 패키지 이름이 정확히 맞거나, 설정에 적은 기관이 낸 기록의
 * 제품 이름이 설정과 같을 때만 넣는다. 범위를 다 읽지 못하면 넣지 않는다.
 */

const SEVERITIES: Record<string, KnownSeverity> = {
	critical: 'critical',
	high: 'high',
	medium: 'moderate',
	moderate: 'moderate',
	low: 'low'
};

const severityOf = (label: string | null | undefined): KnownSeverity =>
	SEVERITIES[label?.toLowerCase() ?? ''] ?? 'unknown';

/** 공지의 패키지 칸. 한 칸에 `laravel/framework, illuminate/database`처럼 여럿을 적거나 끝에 /를 붙이기도 한다. */
export const advisoryNames = (name: string | null | undefined) =>
	(name ?? '').split(',').map((part) => part.trim().replace(/\/$/, '').toLowerCase());

/** 고친 버전 칸. `>=1.20.0`, `=>12.3.6`, `v13.40.0`처럼 앞에 붙인 것을 떼면 버전 하나만 남아야 한다. */
const PATCHED = /^\s*(?:>=|=>|=)?\s*v?(\d[\w.+-]*)\s*$/;
const AT_LEAST = /^>=\s*v?(\d[\w.+-]*)$/;

/** 쉼표로 이은 범위를 구간으로 나눈다. `>= 1.0, < 1.5`는 한 구간, `< 14.2, 15.0 - 15.4`는 두 구간이다. */
function segmentsOf(range: string): string[] {
	const segments: string[] = [];
	for (const part of range.split(',').map((text) => text.trim())) {
		const previous = segments.at(-1);
		if (previous?.startsWith('>') && !previous.includes('<') && part.startsWith('<')) {
			segments[segments.length - 1] = `${previous}, ${part}`;
		} else segments.push(part);
	}
	return segments;
}

/**
 * 공지의 범위 칸과 고친 버전 칸을 기록 형식으로 바꾼다.
 * 위쪽을 열어 둔 범위(`>=1.13.0`)는 고친 버전 칸이 상한이다. 그 칸이 버전 하나로 읽히지 않으면
 * 어디까지 해당하는지 모르므로 읽지 못한 것으로 둔다. 칸이 비었으면 아직 고친 버전이 없는 것이다.
 */
function versionsOf(range: string, patched: string | null | undefined): CveVersion[] {
	const segments = segmentsOf(range);
	return segments.map((segment) => {
		if (!segment.startsWith('>') || segment.includes('<') || !patched?.trim()) {
			return { version: segment, status: 'affected' };
		}
		const introduced = AT_LEAST.exec(segment)?.[1];
		const fixed = segments.length === 1 ? PATCHED.exec(patched)?.[1] : undefined;
		return introduced && fixed
			? { version: introduced, lessThan: fixed, status: 'affected' }
			: { version: `${segment} (고친 버전 ${patched})`, status: 'unreadable' };
	});
}

/**
 * 저장소 공지 하나를 이 패키지의 취약점으로 바꾼다. 다른 패키지의 공지거나 범위를 다 읽지 못하면 없다.
 * otherNames는 공지가 이 패키지를 부르는 다른 이름이다(`Docker Engine`).
 */
export function fromGithubAdvisory(
	advisory: GithubAdvisory,
	name: string,
	scheme: VersionScheme,
	otherNames: string[] = []
): Vulnerability | undefined {
	if (advisory.withdrawn_at) return undefined;
	const names = [name, ...otherNames].map((each) => each.toLowerCase());
	const entries = (advisory.vulnerabilities ?? []).filter((item) =>
		advisoryNames(item.package?.name).some((each) => names.includes(each))
	);
	if (!entries.length) return undefined;
	const versions = entries.flatMap((item) =>
		versionsOf(item.vulnerable_version_range ?? '', item.patched_versions)
	);
	const unreadable = versions.filter(({ status }) => status === 'unreadable');
	const { intervals, unparsed } = toCveIntervals(versions, scheme);
	if (unreadable.length || unparsed.length || !intervals.length) {
		const reason = [...unreadable.map(({ version }) => version), ...unparsed].join(' ');
		console.log(`${name}: ${advisory.ghsa_id}는 공지의 버전 범위를 읽을 수 없어 넣지 않는다 ${reason}`);
		return undefined;
	}
	const { cvss_v4, cvss_v3 } = advisory.cvss_severities ?? {};
	const vectors = [cvss_v4?.vector_string, cvss_v3?.vector_string].filter((vector) => !!vector);
	return {
		id: advisory.cve_id ?? advisory.ghsa_id,
		sourceId: advisory.ghsa_id,
		aliases: advisory.cve_id ? [advisory.ghsa_id] : [],
		title: advisory.summary.trim(),
		summary: advisory.description ? excerpt(advisory.description) : undefined,
		severity: severityOf(advisory.severity),
		cvss: scoreVectors(vectors as string[]),
		published: advisory.published_at.slice(0, 10),
		modified: advisory.updated_at?.slice(0, 10),
		weaknesses: advisory.cwe_ids?.length ? advisory.cwe_ids.map((id) => ({ id })) : undefined,
		intervals,
		links: [{ kind: 'vendor', url: advisory.html_url }],
		unreviewed: true
	};
}

/**
 * spring.io 공지의 범위. 범위마다 모듈을 따로 적은 것은 그 모듈만 본다.
 * 누구나 받을 수 있는 수정 버전이 있으면 그 버전 미만으로, 없으면 마지막 해당 버전까지로 적는다.
 */
export function springRanges(
	advisory: SpringAdvisory,
	name: string,
	scheme: VersionScheme
): Interval[] {
	return advisory.versions
		.filter(({ artifacts }) => (artifacts ?? advisory.artifacts).includes(name))
		.map(({ introduced, 'last-affected': lastAffected, fixes = [] }) => {
			const open = fixes.find(({ availability }) => availability === 'oss')?.version;
			const last = lastAffected ? scheme.normalize(lastAffected) : undefined;
			const fixed = open ? scheme.normalize(open) : undefined;
			const usable = fixed && (!last || scheme.compare(fixed, last) > 0);
			return {
				...(introduced ? { introduced: scheme.normalize(introduced) } : {}),
				...(usable ? { fixed } : last ? { lastAffected: last } : {})
			};
		});
}

async function fromSpring(
	advisory: SpringAdvisory,
	name: string,
	scheme: VersionScheme
): Promise<Vulnerability | undefined> {
	const intervals = springRanges(advisory, name, scheme);
	if (!intervals.length) return undefined;
	const text = await loadSpringText(advisory.id);
	return {
		id: advisory.id,
		sourceId: advisory.id,
		aliases: [],
		title: text.title,
		summary: text.description ? excerpt(text.description) : undefined,
		severity: severityOf(advisory.severity),
		cvss: text.vector ? scoreVectors([text.vector]) : undefined,
		published: advisory.published,
		intervals,
		links: [{ kind: 'vendor', url: `https://spring.io/security/${advisory.id.toLowerCase()}` }],
		unreviewed: true
	};
}

type Context = {
	target: Target;
	name: string;
	scheme: VersionScheme;
	/** 출처에서 이미 받은 취약점의 모든 번호. */
	known: ReadonlySet<string>;
	epss: EpssScores;
};

async function load(source: VendorSource, context: Context): Promise<(Vulnerability | undefined)[]> {
	const { target, name, scheme, known, epss } = context;
	if (source.kind === 'github') {
		const otherNames =
			name === target.name ? [...(target.github?.modules ?? []), ...(source.products ?? [])] : [];
		return (await loadRepositoryAdvisories(source.repository))
			.filter(({ ghsa_id, cve_id }) => !known.has(ghsa_id) && !known.has(cve_id ?? ''))
			.map((advisory) => fromGithubAdvisory(advisory, name, scheme, otherNames));
	}
	if (source.kind === 'spring') {
		const missing = (await loadSpringAdvisories()).filter(({ id }) => !known.has(id));
		return Promise.all(missing.map((advisory) => fromSpring(advisory, name, scheme)));
	}
	const found = await searchNvd({
		sourceIdentifier: source.source,
		...(source.keyword ? { keywordSearch: source.keyword } : {})
	});
	const products = source.products.map((product) => product.toLowerCase());
	return Promise.all(
		found
			.filter(({ id }) => !known.has(id))
			.map(async ({ id }) =>
				toUnreviewed(
					id,
					await fetchRecord(id),
					{ ecosystem: target.ecosystem, name, scheme, epss },
					known,
					(entry) =>
						refersToPackage(entry, target.ecosystem, name) ||
						(name === target.name && products.includes(entry.product?.trim().toLowerCase() ?? ''))
				)
			)
	);
}

export async function loadVendorSupplement(
	target: Target,
	name: string,
	scheme: VersionScheme,
	already: Vulnerability[],
	epss: EpssScores
): Promise<Vulnerability[]> {
	const known = new Set(already.flatMap(({ id, sourceId, aliases }) => [id, sourceId, ...aliases]));
	const loaded = await Promise.all(
		(target.vendor ?? []).map((source) => load(source, { target, name, scheme, known, epss }))
	);
	const byId = new Map<string, Vulnerability>();
	for (const vulnerability of loaded.flat()) {
		if (!vulnerability || byId.has(vulnerability.id)) continue;
		byId.set(vulnerability.id, { ...vulnerability, epss: epss.get(vulnerability.id) });
	}
	return [...byId.values()];
}
