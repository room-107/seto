import type { PackageData, VersionEntry, Vulnerability } from '#lib/data/types.ts';

/** 한 버전에 걸린, 함께 배포되는 관련 패키지의 취약점. 같은 취약점이 여러 패키지에 걸리면 한 줄로 묶는다. */
export type RelatedHit = { vulnerability: Vulnerability; packages: string[] };

/** 좁은 컨트롤에서는 Maven groupId를 생략한다. 목록과 주소에는 전체 이름을 쓴다. */
export function shortPackageName(name: string): string {
	return name.slice(name.indexOf(':') + 1);
}

/** 버전마다 함께 배포되는 선택 모듈에 걸린 취약점 수. 선택 모듈이 없는 제품이면 없다. */
export function countModules(data: PackageData): Map<string, number> | undefined {
	if (!data.related.some(({ lockstep }) => lockstep)) return undefined;
	return new Map(data.versions.map((entry) => [entry.version, relatedAt(data, entry).length]));
}

export function relatedAt(data: PackageData, entry: VersionEntry, name?: string): RelatedHit[] {
	const byId = new Map<string, RelatedHit>();
	for (const pkg of data.related) {
		if (name && pkg.name !== name) continue;
		for (const index of entry.related?.[pkg.name] ?? []) {
			const vulnerability = pkg.vulnerabilities[index];
			const hit = byId.get(vulnerability.id);
			if (hit) hit.packages.push(pkg.name);
			else byId.set(vulnerability.id, { vulnerability, packages: [pkg.name] });
		}
	}
	return [...byId.values()];
}
