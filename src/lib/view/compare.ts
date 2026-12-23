import type { PackageData, VersionEntry, Vulnerability } from '#lib/data/types.ts';
import { relatedAt } from './related.ts';
import { summarize, type VulnerabilityStats } from './versions.ts';

/** 두 버전의 취약점을 나눈 것. fixed와 remaining을 더하면 지금 버전, remaining과 added를 더하면 옮길 버전이다. */
export type Groups<T> = Record<GroupKey, T[]>;

export const GROUP_KEYS = ['fixed', 'remaining', 'added'] as const;

export type GroupKey = (typeof GROUP_KEYS)[number];

export type OptionalComparison = {
	groups: Groups<Vulnerability>;
	/** 취약점 번호마다 걸린 모듈 이름. */
	packages: Map<string, string[]>;
	/** 버전마다 걸린 전체 건수. 견주지 못한 모듈도 들어 있어 버전 표의 선택 모듈 열과 같다. */
	totals: { current: number; target: number };
	/** 두 버전 가운데 한쪽에만 배포돼 견줄 수 없는 모듈. */
	incomparable: string[];
};

/**
 * 주소에 적힌 두 버전의 상태.
 * unknown은 목록에 없는 버전, incomplete는 아직 고르지 않은 칸이 있을 때다.
 */
export type Comparison =
	| { kind: 'unknown'; from: string; to: string; unknown: string[] }
	| { kind: 'incomplete'; from: string; to: string; entry?: VersionEntry }
	| { kind: 'same'; from: string; to: string }
	| ReadyComparison;

export type ReadyComparison = {
	kind: 'ready';
	from: string;
	to: string;
	current: VersionEntry;
	target: VersionEntry;
	/** 옮길 버전이 지금 버전보다 낮다. */
	downgrade: boolean;
	base: Groups<Vulnerability>;
	/** 함께 배포되는 선택 모듈. 본체 건수에 넣지 않는다. */
	optional?: OptionalComparison;
};

/** 표의 권장 버전과 같다. 규칙은 수집할 때 적용돼 있다(judge/safe.ts). */
export function recommendedOf(entry: VersionEntry | undefined): string | undefined {
	return entry?.safe ?? entry?.saferLine;
}

/** 그 버전의 선택 모듈에 걸린 취약점 수. 권장 버전을 적는 곳마다 함께 보여준다. */
export function modulesLeft(data: PackageData, version: string): number {
	const entry = findEntry(data, version);
	return entry ? relatedAt(data, entry).length : 0;
}

function findEntry(data: PackageData, version: string): VersionEntry | undefined {
	return data.versions.find((entry) => entry.version === version);
}

/**
 * 지금 버전을 바꿀 때 옮길 버전에 넣을 값. 직접 고른 버전은 그대로 두고,
 * 비어 있거나 앞 버전의 권장 버전이었으면 새 버전의 권장 버전으로 바꾼다.
 */
export function targetAfterChange(
	data: PackageData,
	previous: { from: string; to: string },
	from: string
): string {
	const untouched = !previous.to || previous.to === recommendedOf(findEntry(data, previous.from));
	return untouched ? (recommendedOf(findEntry(data, from)) ?? '') : previous.to;
}

function split<T>(current: readonly T[], target: readonly T[], keyOf: (item: T) => unknown): Groups<T> {
	const before = new Set(current.map(keyOf));
	const after = new Set(target.map(keyOf));
	return {
		fixed: current.filter((item) => !after.has(keyOf(item))),
		remaining: current.filter((item) => after.has(keyOf(item))),
		added: target.filter((item) => !before.has(keyOf(item)))
	};
}

function compareOptional(
	data: PackageData,
	current: VersionEntry,
	target: VersionEntry
): OptionalComparison | undefined {
	const names = data.related.filter((pkg) => pkg.lockstep).map((pkg) => pkg.name);
	const shipped = (entry: VersionEntry, name: string) => entry.related?.[name] !== undefined;
	const comparable = names.filter((name) => shipped(current, name) && shipped(target, name));
	const incomparable = names.filter((name) => shipped(current, name) !== shipped(target, name));
	if (!comparable.length && !incomparable.length) return undefined;

	const hitsOf = (entry: VersionEntry) =>
		relatedAt(data, {
			...entry,
			related: Object.fromEntries(comparable.map((name) => [name, entry.related?.[name] ?? []]))
		});
	const [before, after] = [hitsOf(current), hitsOf(target)];
	const hits = split(before, after, ({ vulnerability }) => vulnerability.id);
	const packages = new Map<string, string[]>();
	for (const { vulnerability, packages: found } of [...before, ...after]) {
		packages.set(vulnerability.id, [
			...new Set([...(packages.get(vulnerability.id) ?? []), ...found])
		]);
	}
	const vulnerabilitiesOf = (key: GroupKey) => hits[key].map((hit) => hit.vulnerability);
	return {
		groups: {
			fixed: vulnerabilitiesOf('fixed'),
			remaining: vulnerabilitiesOf('remaining'),
			added: vulnerabilitiesOf('added')
		},
		packages,
		totals: { current: relatedAt(data, current).length, target: relatedAt(data, target).length },
		incomparable
	};
}

/**
 * 주소의 두 버전을 견준다. 어떤 버전에 무엇이 걸리는지는 수집할 때 정한 표의 값(vulns)을 그대로 쓴다.
 * 옮길 버전이 비어 있으면 권장 버전을 쓴다.
 */
export function compareVersions(
	data: PackageData,
	query: { from: string; to: string }
): Comparison {
	const { from } = query;
	const current = findEntry(data, from);
	const to = query.to || (recommendedOf(current) ?? '');
	const target = findEntry(data, to);

	const unknown = [...new Set([!current && from, !target && to].filter((version) => !!version))];
	if (unknown.length) return { kind: 'unknown', from, to, unknown: unknown as string[] };
	if (!current || !target) return { kind: 'incomplete', from, to, entry: current };
	if (current === target) return { kind: 'same', from, to };

	const base = split(current.vulns, target.vulns, (index) => index);
	const vulnerabilitiesOf = (key: GroupKey) => base[key].map((index) => data.vulnerabilities[index]);
	return {
		kind: 'ready',
		from,
		to,
		current,
		target,
		// 목록은 최신순이라 뒤에 있을수록 낮은 버전이다.
		downgrade: data.versions.indexOf(target) > data.versions.indexOf(current),
		base: {
			fixed: vulnerabilitiesOf('fixed'),
			remaining: vulnerabilitiesOf('remaining'),
			added: vulnerabilitiesOf('added')
		},
		optional: compareOptional(data, current, target)
	};
}

/**
 * 첫 줄에 적을 결론. 지원이 끝난 버전은 그 뒤의 취약점을 평가받지 않아,
 * 목록에 없다는 것만으로 해결됐다거나 취약점이 없다고 말할 수 없다.
 */
export type Verdict =
	| 'targetUnassessed'
	| 'currentUnassessed'
	| 'fixed'
	| 'mixed'
	| 'worse'
	| 'unchanged'
	| 'clean';

export function verdictOf({ current, target, base }: ReadyComparison): Verdict {
	const { fixed, remaining, added } = base;
	if (target.eol) return 'targetUnassessed';
	if (current.eol && !fixed.length) return 'currentUnassessed';
	if (fixed.length) return added.length ? 'mixed' : 'fixed';
	if (added.length) return 'worse';
	return remaining.length ? 'unchanged' : 'clean';
}

export type GroupStats = Pick<VulnerabilityStats, 'counts'> & {
	total: number;
	/** 심각도가 적히지 않은 건수. */
	unknown: number;
	/** 실제 공격에 쓰였다고 확인된 건수. */
	exploited: number;
};

export function groupStats(vulnerabilities: Vulnerability[]): GroupStats {
	return {
		counts: summarize(vulnerabilities).counts,
		total: vulnerabilities.length,
		unknown: vulnerabilities.filter(({ severity }) => severity === 'unknown').length,
		exploited: vulnerabilities.filter(({ kev }) => kev).length
	};
}
