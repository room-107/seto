import type { Vulnerability } from '#lib/data/types.ts';
import type { Lifecycle } from '#lib/judge/lifecycle.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import type { EpssScores } from './epss.ts';
import { fetchRecord } from './cve-list.ts';
import { queryPackage, queryVersion } from './osv.ts';
import { toVulnerabilities } from './osv-vulnerabilities.ts';

export type Release = {
	version: string;
	released: string;
	/** 배포자가 쓰지 말라고 거둬들인 버전. 목록에서 아예 빠지는 종류(crates, NuGet, RubyGems)에는 없다. */
	withdrawn?: true;
	/** 이 버전을 설치하면 같이 설치되며 버전이 하나로 정해진 의존 패키지. 이름 → 버전. npm만 준다. */
	pinned?: Record<string, string>;
};

export type ReleaseList = { releases: Release[]; latest?: string };

/** 종류(npm, Maven 등)마다 다른 수집 방법. 나머지 과정은 종류를 모른다. */
export type Ecosystem = {
	/** 대부분은 종류마다 하나지만, 데이터베이스는 제품마다 계열 규칙이 다르다. */
	scheme(name: string): VersionScheme;
	listReleases(name: string): Promise<ReleaseList>;
	/** previous는 지난 수집 결과의 취약점이다. 지난번에 읽은 제조사 자료가 이번에 읽히지 않을 때 쓴다. */
	loadVulnerabilities(
		name: string,
		epss: EpssScores,
		previous?: Vulnerability[]
	): Promise<Vulnerability[]>;
	registryUrl(name: string): string;
	/** 계열마다의 지원 종료. 언어와 서버처럼 제조사가 지원 기간을 정한 종류만 준다. */
	endOfLife?(name: string): Promise<Lifecycle>;
	/** 출처에 버전을 지정해 물었을 때 해당한다고 답하는 취약점 번호. 검증에 쓴다. */
	queryAffectedIds(name: string, version: string): Promise<string[]>;
	/** 대조하는 출처가 알고 있는 번호 전부. 출처가 늦게 채워지는 종류만 준다. queryAffectedIds 뒤에 부른다. */
	knownIds?(name: string): Promise<Set<string> | undefined>;
	/**
	 * 대조하는 출처가 답하지만 그 버전에서는 표의 대상이 아닌 번호인지. 출처가 다른 제품을
	 * 섞어 적는 종류만 준다.
	 */
	outOfScope?(name: string, id: string, version: string): Promise<boolean>;
};

/**
 * 제목이 요약의 첫머리와 같으면 출처가 제목을 따로 적지 않은 것이다(FastAPI의 PYSEC-2024-38).
 * CVE 공식 기록에 제목이 있으면 그것을 쓴다. 기록을 받지 못하면 그대로 둔다.
 */
async function withRecordTitle(vulnerability: Vulnerability): Promise<Vulnerability> {
	const { id, title, summary } = vulnerability;
	if (!id.startsWith('CVE-') || !summary?.startsWith(title)) return vulnerability;
	const record = await fetchRecord(id).catch(() => undefined);
	const official = record?.containers.cna.title?.trim();
	return official ? { ...vulnerability, title: official } : vulnerability;
}

type OsvBacked = Pick<Ecosystem, 'loadVulnerabilities' | 'queryAffectedIds'>;

/** OSV에서 취약점을 받는 종류가 같이 쓰는 부분. */
export function osvBacked(
	osvEcosystem: string,
	scheme: VersionScheme,
	sameName: (a: string, b: string) => boolean = (a, b) => a === b
): OsvBacked {
	return {
		async loadVulnerabilities(name, epss) {
			const list = toVulnerabilities(await queryPackage(osvEcosystem, name), {
				matches: (pkg) => pkg.ecosystem === osvEcosystem && sameName(pkg.name, name),
				scheme,
				epss
			});
			return Promise.all(list.map(withRecordTitle));
		},
		async queryAffectedIds(name, version) {
			const records = await queryVersion(osvEcosystem, name, version);
			return records.filter((record) => !record.withdrawn).map((record) => record.id);
		}
	};
}
