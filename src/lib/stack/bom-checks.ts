import type { Vulnerability } from '#lib/data/types.ts';
import type { SaferVersion } from '#lib/judge/safe.ts';
import { libraryKey, type LibraryCheck, type LibraryChecks } from './libraries.ts';

/**
 * BOM이 정하는 버전 가운데 등록되지 않은 것을 수집할 때 OSV에서 확인한 결과.
 * static/data/boms/{제품}/checks/ 아래에 계열마다의 결과, 취약점 목록, 상세 글을 나눠 둔다.
 */

/** 그룹마다, 확인한 버전이 같은 아티팩트를 묶은 것. */
export type ArtifactVersions = Record<string, [artifacts: string[], versions: string[]][]>;

/** checks/{계열}.json. 어디에도 없는 것은 확인하지 않은 것이다. */
export type BomChecksFile = {
	clean: ArtifactVersions;
	/** 공개된 버전인지 확인되지 않은 것. */
	unlisted: ArtifactVersions;
	/** 답을 받지 못한 것. */
	failed: ArtifactVersions;
	/** `그룹:아티팩트`와 버전마다 걸린 취약점의 번호. */
	affected: Record<string, Record<string, { ids: string[] } & SaferVersion>>;
};

/** 상세를 열 때만 쓰는 칸. 취약점 자료의 대부분을 차지한다. */
export type VulnerabilityDetail = Pick<Vulnerability, 'summary' | 'references' | 'exact'>;

/** checks/vulnerabilities.json. `그룹:아티팩트`마다 어느 계열에서든 걸린 취약점이고 상세는 빠져 있다. */
export type BomVulnerabilities = Record<string, Omit<Vulnerability, keyof VulnerabilityDetail>[]>;

/** checks/details/{그룹}.json. `그룹:아티팩트`와 취약점 번호마다의 상세. */
export type BomDetails = Record<string, Record<string, VulnerabilityDetail>>;

const STATUSES = ['clean', 'unlisted', 'failed'] as const;

export function readBomChecks(
	file: BomChecksFile,
	vulnerabilities: BomVulnerabilities
): LibraryChecks {
	const checks = new Map<string, LibraryCheck>();
	const add = (name: string, version: string, check: LibraryCheck) =>
		checks.set(libraryKey({ source: 'maven', name, version }), check);
	for (const status of STATUSES) {
		for (const [group, entries] of Object.entries(file[status])) {
			for (const [artifacts, versions] of entries) {
				for (const artifact of artifacts) {
					for (const version of versions) add(`${group}:${artifact}`, version, { status });
				}
			}
		}
	}
	for (const [name, versions] of Object.entries(file.affected)) {
		const known = new Map(vulnerabilities[name]?.map((each) => [each.id, each]));
		for (const [version, { ids, ...safer }] of Object.entries(versions)) {
			const found = ids.flatMap((id) => known.get(id) ?? []);
			// 두 파일이 서로 다른 날의 것이면 빠진 번호가 있을 수 있다. 건수를 줄여 적지 않는다.
			add(
				name,
				version,
				found.length === ids.length
					? { status: 'affected', vulnerabilities: found, ...safer }
					: { status: 'failed' }
			);
		}
	}
	return checks;
}
