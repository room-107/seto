import type { PackageData, VersionEntry, Vulnerability } from '#lib/data/types.ts';

/** 한 버전에 걸린, 함께 배포되는 관련 패키지의 취약점. 같은 취약점이 여러 패키지에 걸리면 한 줄로 묶는다. */
export type RelatedHit = { vulnerability: Vulnerability; packages: string[] };

export function relatedAt(data: PackageData, entry: VersionEntry): RelatedHit[] {
	const byId = new Map<string, RelatedHit>();
	for (const pkg of data.related) {
		for (const index of entry.related?.[pkg.name] ?? []) {
			const vulnerability = pkg.vulnerabilities[index];
			const hit = byId.get(vulnerability.id);
			if (hit) hit.packages.push(pkg.name);
			else byId.set(vulnerability.id, { vulnerability, packages: [pkg.name] });
		}
	}
	return [...byId.values()];
}

/** 버전 표에 관련 패키지 열을 둘지. 함께 배포되는 관련 패키지가 있을 때만 둔다. */
export function hasLockstepRelated(data: PackageData): boolean {
	return data.related.some((pkg) => pkg.lockstep);
}
