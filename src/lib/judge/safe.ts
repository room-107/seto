import type { VersionScheme } from '#lib/versions/scheme.ts';

export type SafeInput = { version: string; line: string; prerelease: boolean; affected: boolean };

export type SaferVersion = { safe?: string; saferLine?: string };

/**
 * 취약점이 있는 버전마다 옮겨 갈 버전을 찾는다.
 * safe는 같은 계열에서 알려진 취약점이 없는 가장 낮은 상위 정식 버전이고,
 * 없으면 saferLine에 위 계열 중 가장 가까운 계열의 가장 낮은 안전한 버전을 적는다.
 */
export function findSaferVersions(
	inputs: readonly SafeInput[],
	scheme: VersionScheme
): Map<string, SaferVersion> {
	const ascending = [...inputs].sort((a, b) => scheme.compare(a.version, b.version));
	const lines: string[] = [];
	const lowestSafe = new Map<string, string>();
	for (const row of ascending) {
		if (!lines.includes(row.line)) lines.push(row.line);
		if (!row.affected && !row.prerelease && !lowestSafe.has(row.line)) {
			lowestSafe.set(row.line, row.version);
		}
	}

	const result = new Map<string, SaferVersion>();
	const nearestSafeAbove = new Map<string, string>();
	for (const row of ascending.toReversed()) {
		if (row.affected) {
			const safe = nearestSafeAbove.get(row.line);
			if (safe) {
				result.set(row.version, { safe });
			} else {
				const saferLine = lines
					.slice(lines.indexOf(row.line) + 1)
					.map((line) => lowestSafe.get(line))
					.find((version) => version !== undefined);
				result.set(row.version, saferLine ? { saferLine } : {});
			}
		} else if (!row.prerelease) {
			nearestSafeAbove.set(row.line, row.version);
		}
	}
	return result;
}
