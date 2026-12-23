import type { Interval, Vulnerability } from '#lib/data/types.ts';
import { dottedScheme } from '#lib/versions/dotted.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';

/**
 * 제조사 자료(공지, 이슈)가 취약점 하나에 대해 적은 범위. CVE 기록과 따로 적은 글이라 서로 맞춰 볼 수 있다.
 * 다 읽지 못한 자료는 unread에 까닭을 남긴다. 한 자료에서 일부만 읽은 범위는 쓰지 않는다.
 */
export type VendorStatement = {
	/** CVE 번호. 번호를 받지 않은 공지는 제조사의 번호다. */
	id: string;
	aliases: string[];
	url: string;
	/** 공지를 낸 날. 이슈처럼 날짜를 따로 적지 않는 자료에는 없다. */
	published?: string;
	intervals: Interval[];
	/** 제조사가 고쳤다고 적은 버전. 범위를 바르게 읽었는지 맞춰 보는 데 쓴다. */
	fixed: string[];
	/** 계열마다 고친 버전만 적은 자료. 시작 버전은 말하지 않는다. */
	lineFixes?: string[];
	/** 자료를 다 읽지 못한 까닭. */
	unread?: string;
	/** CVE 번호가 없는 공지로 만든 취약점. */
	standalone?: Vulnerability;
};

export type VendorStatements = ReadonlyMap<string, VendorStatement>;

/** 제조사의 범위를 읽는 곳이 같이 쓰는 비교 규칙. 계열은 제품마다 달라서 쓰지 않는다. */
export const plainVersions: VersionScheme = dottedScheme();

const partsOf = (version: string) => version.split('.').map(Number);

/**
 * `7.11.2 and 6.8.15 이전`처럼 고친 버전만 여럿 적은 글의 범위. 가장 낮은 버전은 처음부터 해당하고,
 * 다음 버전은 앞 버전이 속한 계열이 끝난 뒤부터 해당한다. 두 버전의 메이저가 같으면 마이너가 계열이다.
 */
export function beforeEach(fixes: string[], inclusive = false): Interval[] {
	const sorted = [...new Set(fixes)].sort(plainVersions.compare);
	return sorted.map((fix, index) => {
		const end = inclusive ? { lastAffected: fix } : { fixed: fix };
		if (!index) return end;
		const [major, minor = 0] = partsOf(sorted[index - 1]);
		const introduced = partsOf(fix)[0] === major ? `${major}.${minor + 1}.0` : `${major + 1}.0.0`;
		return { introduced, ...end };
	});
}

/** 범위가 말하는 고친 버전. 마지막 해당 버전만 적었으면 그다음 번호다. */
function fixOf({ fixed, before, lastAffected }: Interval): string | undefined {
	if (fixed ?? before) return fixed ?? before;
	if (!lastAffected) return undefined;
	const parts = partsOf(lastAffected);
	return [...parts.slice(0, -1), (parts.at(-1) as number) + 1].join('.');
}

/**
 * 이슈가 적은 계열별 수정 버전 가운데 아는 범위가 인정하지 않는 것. 아는 범위가 그 계열의 수정 버전을
 * 이슈와 같게 적었으면 시작 버전도 그 범위를 따른다. 다르면 그 계열의 첫 버전부터 해당한다고 본다.
 * 한 계열에 고친 버전이 여럿이면 앞의 수정이 모자라 다시 고친 것이라 마지막 버전만 고친 버전으로 본다.
 */
export function beyondLineFixes(
	fixes: string[],
	intervals: Interval[],
	scheme: VersionScheme
): Interval[] {
	const byLine = Map.groupBy(fixes, (fix) => scheme.line(fix));
	return [...byLine].flatMap(([line, inLine]) => {
		const last = inLine.sort(scheme.compare).at(-1) as string;
		const acknowledged = intervals.some((interval) => {
			const upper = fixOf(interval);
			return upper !== undefined && scheme.compare(last, upper) === 0;
		});
		const first = `${line}.0`;
		return acknowledged || scheme.compare(last, first) <= 0
			? []
			: [{ introduced: first, fixed: last }];
	});
}

/**
 * 마지막 해당 버전만 적은 범위에 같은 계열의 고친 버전을 붙인다. 두 버전 사이에 배포된 버전이 있으면
 * (Kafka 3.2.1까지 해당하고 3.2.3에서 고쳤는데 3.2.2도 배포됐다) 고치기 전 버전이므로 해당한다고 본다.
 */
export function withStatedFixes(
	intervals: Interval[],
	fixes: string[],
	scheme: VersionScheme
): Interval[] {
	return intervals.map((interval) => {
		const { lastAffected, ...rest } = interval;
		if (!lastAffected) return interval;
		const fixed = fixes
			.filter(
				(fix) =>
					scheme.line(fix) === scheme.line(lastAffected) && scheme.compare(fix, lastAffected) > 0
			)
			.sort(scheme.compare)[0];
		return fixed ? { ...rest, fixed } : interval;
	});
}

/** `2.7.0, 2.7.1, 2.8.0`처럼 하나씩 적은 버전을 사이에 배포된 버전이 없으면 한 범위로 잇는다. */
export function joinListed(
	intervals: Interval[],
	published: string[],
	scheme: VersionScheme
): Interval[] {
	const isSingle = ({ introduced, lastAffected }: Interval) =>
		introduced !== undefined && introduced === lastAffected;
	const singles = intervals
		.filter(isSingle)
		.map(({ introduced }) => introduced as string)
		.sort(scheme.compare);
	const joined: { introduced: string; lastAffected: string }[] = [];
	for (const version of singles) {
		const current = joined.at(-1);
		const between =
			current &&
			published.some(
				(other) =>
					scheme.compare(other, current.lastAffected) > 0 && scheme.compare(other, version) < 0
			);
		if (current && !between) current.lastAffected = version;
		else joined.push({ introduced: version, lastAffected: version });
	}
	return [...intervals.filter((interval) => !isSingle(interval)), ...joined];
}

/**
 * 고친 버전이 배포되지 않았으면 고친 버전으로 권하지 않는다. RabbitMQ는 지원이 끝난 계열의 수정 버전을
 * 유료 고객에게만 주고, MongoDB는 번호를 건너뛰거나 배포보다 먼저 적는다. 범위는 그대로 두고 상한으로만
 * 적는다. 배포 목록이 시작되기 전의 옛 계열은 알 수 없어 그대로 둔다.
 */
export function withoutUnpublishedFixes(
	intervals: Interval[],
	published: string[],
	scheme: VersionScheme
): Interval[] {
	const newest = [...published].sort(scheme.compare).at(-1);
	return intervals.map(({ fixed, ...rest }) => {
		if (!fixed) return rest;
		const inLine = published.filter((version) => scheme.line(version) === scheme.line(fixed));
		const available = inLine.some((version) => scheme.compare(version, fixed) >= 0);
		const unlisted = !inLine.length && newest !== undefined && scheme.compare(fixed, newest) < 0;
		return available || unlisted ? { ...rest, fixed } : { ...rest, before: fixed };
	});
}
