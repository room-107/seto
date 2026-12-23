import type { VersionEntry } from '#lib/data/types.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';

export type SaferVersion = Pick<VersionEntry, 'safe' | 'saferLine'>;

const hasModuleVulnerability = ({ related = {} }: VersionEntry) =>
	Object.values(related).some((indexes) => indexes.length > 0);

type Variants = Pick<VersionScheme, 'variant'>;

/** 실행 환경 표기를 뗀 번호. `13.6.3.jre11`과 `13.6.3.jre8`은 같은 번호다. */
function numberOf(version: string, variant: string | undefined): string {
	return variant ? version.slice(0, -variant.length - 1) : version;
}

/**
 * 취약점이 있거나 지원이 끝난 버전마다 권장 버전을 찾는다. versions는 최신순이다.
 *
 * 권장할 수 있는 것은 알려진 취약점이 없고, 지원 중이고, 배포자가 거둬들이지 않은 정식 버전이다.
 * 저장소가 최신 정식 버전(latest)으로 올리지 않은 더 높은 번호는 권하지 않는다(react-native 1000.0.0).
 *
 * safe는 같은 계열에서 지금보다 높은 것 가운데 가장 새로운 버전이다. 선택 모듈에도 취약점이 없는 것을
 * 먼저 고르고, 그런 것이 없으면 모듈에 취약점이 남은 가장 새로운 버전을 고른다. 같은 계열에 없으면
 * saferLine에 가장 가까운 위 계열에서 같은 방법으로 고른 버전을 적는다.
 *
 * 계열은 메이저다. 메이저 안의 작은 계열을 따로 지원하는 제품(PHP 8.4, MySQL 8.4)은 그 계열이다.
 */
export function findSaferVersions(
	versions: readonly VersionEntry[],
	latest: string,
	scheme?: Variants
): Map<string, SaferVersion> {
	const rows = versions.map((entry, at) => {
		const variant = scheme?.variant?.(entry.version);
		return { entry, at, variant, number: numberOf(entry.version, variant) };
	});
	const latestAt = versions.findIndex((entry) => entry.version === latest);
	// 출처가 한 환경용의 번호로만 범위를 적으면 같은 번호의 다른 환경용이 빠져 보인다(mssql-jdbc).
	const affected = new Set(rows.filter(({ entry }) => entry.vulns.length).map(({ number }) => number));
	const candidates = rows.filter(
		({ entry, at, number }) =>
			!entry.prerelease &&
			!entry.eol &&
			!entry.withdrawn &&
			!affected.has(number) &&
			at >= latestAt
	);
	const lines = [...new Set(versions.map((entry) => entry.line))];
	const byLine = new Map(
		lines.map((line) => [line, candidates.filter(({ entry }) => entry.line === line)])
	);

	/** 그 계열에서 current보다 높은 후보. 같은 실행 환경용이 있으면 그것만 본다. */
	function higherIn(line: string, current: (typeof rows)[number]): VersionEntry[] {
		const higher = (byLine.get(line) ?? []).filter(({ at }) => at < current.at);
		const same = higher.filter(({ variant }) => variant === current.variant);
		return (same.length ? same : higher).map(({ entry }) => entry);
	}

	/** 가까운 계열부터 본다. 선택 모듈까지 깨끗한 버전이 있는 계열이 먼저다. */
	function pick(groups: VersionEntry[][]): string | undefined {
		const clean = groups.flatMap((group) => group.find((entry) => !hasModuleVulnerability(entry)) ?? []);
		return (clean[0] ?? groups.find((group) => group.length)?.[0])?.version;
	}

	const result = new Map<string, SaferVersion>();
	for (const current of rows) {
		const { version, line, vulns, eol } = current.entry;
		if (!vulns.length && !eol) continue;
		const safe = pick([higherIn(line, current)]);
		if (safe) {
			result.set(version, { safe });
			continue;
		}
		const above = lines.slice(0, lines.indexOf(line)).toReversed();
		const saferLine = pick(above.map((name) => higherIn(name, current)));
		result.set(version, saferLine ? { saferLine } : {});
	}
	return result;
}

/** 버전마다 권장 버전을 새로 적는다. 다시 수집하지 않고 규칙만 바꿀 때도 같은 결과가 나온다. */
export function withSaferVersions(
	versions: readonly VersionEntry[],
	latest: string,
	scheme?: Variants
): VersionEntry[] {
	const cleared = versions.map(({ safe: _safe, saferLine: _saferLine, ...entry }) => entry);
	const safer = findSaferVersions(cleared, latest, scheme);
	return cleared.map(({ related, ...entry }) => ({
		...entry,
		...safer.get(entry.version),
		...(related ? { related } : {})
	}));
}
