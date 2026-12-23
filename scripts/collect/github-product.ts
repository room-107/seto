import type { EcosystemId, Interval, Vulnerability } from '#lib/data/types.ts';
import { toAffectedSpec } from '#lib/judge/affected.ts';
import { toCveIntervals } from '#lib/judge/cve-record.ts';
import { coversAllReleases, releaseRanges } from '#lib/judge/module-bounds.ts';
import type { OsvVulnerability } from '#lib/judge/osv.ts';
import { mergeSameVulnerabilities } from '#lib/judge/same-vulnerability.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import { targets, type Target } from '../../seto.config.ts';
import { fetchRecord, type CveAffected } from './cve-list.ts';
import { osvBacked, type Ecosystem } from './ecosystem.ts';
import type { EpssScores } from './epss.ts';
import { githubReleases, mergeReleases } from './github-releases.ts';
import { queryVersion } from './osv.ts';
import { widen } from './vendor-ranges.ts';

/**
 * 패키지 저장소에 새 버전이 올라오지 않는 제품. Go 모듈은 go.mod의 경로를 메이저에 맞춰 바꾸지 않으면
 * 프록시가 새 태그를 내주지 않고(Grafana는 6.1.6, Vault는 1.21.4까지), npm 배포를 그만둔 제품도 있다(NocoDB).
 * 버전은 GitHub 릴리스에서 받아 저장소의 옛 버전과 합친다.
 *
 * 출처도 저장소에 있는 버전까지만 안다. 새 버전의 취약점은 설정의 vendor에 적은 제조사 자료로 채운다.
 * vendor 없이 github만 적으면 새 버전이 모두 깨끗해 보인다.
 */

type GithubTarget = Target & { github: NonNullable<Target['github']> };

/** 기록에서 이 제품의 항목. 설정에 적은 제품 이름이 먼저고, 없으면 `제조사/제품`이 저장소와 같은 것이다. */
export function productEntries(
	affected: CveAffected[],
	products: string[],
	repository: string
): CveAffected[] {
	const clean = (text: string | undefined) => text?.trim().toLowerCase() ?? '';
	const names = products.map(clean);
	const named = affected.filter(({ product }) => names.includes(clean(product)));
	return named.length
		? named
		: affected.filter(({ vendor, product }) =>
				[clean(product), `${clean(vendor)}/${clean(product)}`].includes(repository.toLowerCase())
			);
}

/** 제조사가 낸 CVE 기록의 범위. 다 읽지 못하면 없는 것으로 본다. */
async function recordRanges(
	{ vendor = [], github }: GithubTarget,
	id: string,
	scheme: VersionScheme
): Promise<Interval[]> {
	const record = id.startsWith('CVE-') ? await fetchRecord(id) : undefined;
	const products = vendor.flatMap((source) =>
		source.kind === 'spring' ? [] : (source.products ?? [])
	);
	const entries = productEntries(
		record?.containers.cna.affected ?? [],
		products,
		github.repository
	);
	const { intervals, unparsed } = toCveIntervals(
		entries.flatMap((entry) => entry.versions ?? []),
		scheme
	);
	return unparsed.length ? [] : intervals;
}

/**
 * 출처의 기록이 이 이름에 제품 버전으로 견줄 수 있는 범위를 적었는지. 전부 해당한다고만 적거나
 * 커밋 버전으로만 적은 기록은 어느 버전을 물어도 해당한다고 답해서 표와 견줄 수 없다.
 */
export function namesReleases(
	record: OsvVulnerability,
	name: string,
	scheme: VersionScheme
): boolean {
	return (record.affected ?? [])
		.filter((affected) => affected.package?.name === name)
		.some((affected) => releaseRanges(toAffectedSpec(affected, scheme).intervals).length > 0);
}

type Options = {
	ecosystem: EcosystemId;
	osvEcosystem: string;
	scheme: VersionScheme;
	/** 출처가 이 제품의 취약점을 나눠 올리는 이름들. Go는 메이저마다 경로가 다르다. */
	namesOf?(name: string): string[];
};

/** 설정에 github을 적은 대상만 GitHub 릴리스로 다루고, 나머지는 base에 그대로 맡긴다. */
export function withGithubProducts(
	base: Ecosystem,
	{ ecosystem, osvEcosystem, scheme, namesOf = (name) => [name] }: Options
): Ecosystem {
	const osv = osvBacked(osvEcosystem, scheme);

	function find(name: string): GithubTarget | undefined {
		const target = targets.find((item) => item.ecosystem === ecosystem && item.name === name);
		return target?.github ? { ...target, github: target.github } : undefined;
	}
	const allNames = ({ name, github }: GithubTarget) => [
		...namesOf(name),
		...(github.modules ?? [])
	];

	async function listReleases({ name, github }: GithubTarget) {
		const [official, registered] = await Promise.all([
			githubReleases(github.repository, github.tagPrefix),
			base.listReleases(name)
		]);
		return { releases: mergeReleases(official, registered.releases, scheme) };
	}

	/**
	 * 출처의 범위를 제품 버전으로 읽는다. 출처가 고친 버전을 모르거나(저장소의 마지막 버전까지 해당)
	 * 커밋 버전으로 적었으면 CVE 기록의 범위를 더한다. fromSource는 출처와 대조할 수 있는 번호다.
	 */
	async function load(
		target: GithubTarget,
		epss: EpssScores
	): Promise<{ vulnerabilities: Vulnerability[]; fromSource: Set<string> }> {
		const [{ releases }, ...lists] = await Promise.all([
			listReleases(target),
			...allNames(target).map((name) => osv.loadVulnerabilities(name, epss))
		]);
		const stable = releases
			.map((release) => scheme.normalize(release.version))
			.filter((version) => version !== undefined)
			.filter((version) => !scheme.isPrerelease(version));
		const fromSource = new Set<string>();
		const read = await Promise.all(
			mergeSameVulnerabilities(lists.flat()).map(async (vulnerability) => {
				const intervals = releaseRanges(vulnerability.intervals);
				if (intervals.length) fromSource.add(vulnerability.id);
				if (coversAllReleases(vulnerability.intervals, scheme)) return { ...vulnerability, intervals };
				const recorded = await recordRanges(target, vulnerability.id, scheme);
				if (intervals.length) return widen({ ...vulnerability, intervals }, recorded, stable, scheme);
				if (recorded.length) return { ...vulnerability, intervals: recorded };
				console.log(
					`${target.name}: ${vulnerability.id}는 제품 버전으로 읽을 범위가 없어 넣지 않는다`
				);
				return undefined;
			})
		);
		return {
			vulnerabilities: read
				.filter((item) => item !== undefined)
				.sort((a, b) => b.published.localeCompare(a.published) || a.id.localeCompare(b.id)),
			fromSource
		};
	}

	return {
		...base,
		scheme: (name) => (find(name) ? scheme : base.scheme(name)),
		async listReleases(name) {
			const target = find(name);
			return target ? listReleases(target) : base.listReleases(name);
		},
		async loadVulnerabilities(name, epss) {
			const target = find(name);
			return target ? (await load(target, epss)).vulnerabilities : base.loadVulnerabilities(name, epss);
		},
		registryUrl(name) {
			const target = find(name);
			return target
				? `https://github.com/${target.github.repository}/releases`
				: base.registryUrl(name);
		},
		async queryAffectedIds(name, version) {
			const target = find(name);
			if (!target) return base.queryAffectedIds(name, version);
			const answers = await Promise.all(
				allNames(target).map(async (each) =>
					(await queryVersion(osvEcosystem, each, version)).filter(
						(record) => !record.withdrawn && namesReleases(record, each, scheme)
					)
				)
			);
			return [...new Set(answers.flat().map((record) => record.id))];
		},
		async knownIds(name) {
			const target = find(name);
			return target ? (await load(target, new Map())).fromSource : base.knownIds?.(name);
		}
	};
}
