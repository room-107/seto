import type { Interval } from '#lib/data/types.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import type { CveVersion } from './cve-record.ts';

/**
 * .NET의 CVE 기록은 제품 이름에 계열과 운영체제가 붙는다(`.NET 8.0 installed on Linux`,
 * `.NET 9.0 runtime`, `ASP.NET Core 8.0`). 상한에는 런타임 버전과 SDK 버전이 섞여 있다.
 * 표의 버전은 런타임 버전이라 런타임 버전으로 읽히는 값만 쓴다.
 */

export type ProductEntry = { product?: string; versions?: CveVersion[] };

/** 기본 이름 뒤에 붙는 계열과 설치 위치. 이 밖의 말이 붙으면 다른 제품이다(`.NET Core SDK`). */
const SUFFIX = /^(?: (\d+\.\d+))?(?: runtime| installed on (?:Linux|Mac OS|Windows))?$/;

/** ASP.NET Core 2.3은 .NET Framework에서 도는 패키지 묶음이다. 그런 런타임 계열은 없다. */
const PACKAGE_ONLY_SERIES = '2.3';

/** `10.0.404`처럼 셋째 자리가 세 자리면 SDK 버전이다. 런타임의 셋째 자리는 두 자리를 넘지 않는다. */
const SDK_PATCH = 100;

/** 시험판 표시(`-rc.2`, ` RC1`, `-preview.4.24266.19`)와 서비스 빌드 표시(`-servicing.21220.11`). */
const BOUND = /^(\d+)\.(\d+)(?:\.(\d+))?(?:[- ]?(?:preview|rc|servicing)[.\d-]*)?$/i;

export function parseDotnetProduct(
	product: string,
	bases: readonly string[]
): { series?: string } | undefined {
	const name = product.trim();
	for (const base of bases) {
		if (!name.startsWith(base)) continue;
		const match = SUFFIX.exec(name.slice(base.length));
		if (match && match[1] !== PACKAGE_ONLY_SERIES) return { series: match[1] };
	}
	return undefined;
}

type Bound = { version: string } | 'sdk' | 'unstated';

/**
 * 표에는 정식 버전만 있다. 시험판 경계는 숫자 부분으로 읽는다(`11.0.0-rc.2 미만`은 11.0.0부터 해당하지 않는다).
 * `10.0.111, 10.0.400`처럼 SDK 버전을 늘어놓은 값도 있다. `publication`처럼 버전이 아닌 값은 적지 않은 것이다.
 */
function readBound(text: string): Bound {
	const parts = text.split(',').map((part) => BOUND.exec(part.trim()));
	if (parts.some((part) => !part)) return 'unstated';
	if (parts.every((part) => Number(part![3] ?? 0) >= SDK_PATCH)) return 'sdk';
	if (parts.length > 1) return 'unstated';
	const [, major, minor, patch = '0'] = parts[0]!;
	return { version: `${major}.${minor}.${patch}` };
}

/** 제품 계열과 다른 첫 자리에서 시작하면(`.NET 8.0`의 `1.0.0 이상`) 그 계열의 처음부터다. */
function readStart(text: string, series: string | undefined): string | undefined {
	const match = BOUND.exec(text.trim());
	const start = match ? `${match[1]}.${match[2]}.${match[3] ?? '0'}` : undefined;
	if (!series) return start;
	return start && start.split('.')[0] === series.split('.')[0] ? start : `${series}.0`;
}

/** 겹치는 범위를 하나로 합친다. 어느 운영체제나 제품에서든 해당하면 해당이다. */
function union(intervals: Interval[], scheme: VersionScheme): Interval[] {
	const sorted = [...intervals].sort((a, b) => scheme.compare(a.introduced!, b.introduced!));
	const merged: Interval[] = [];
	for (const next of sorted) {
		const last = merged.at(-1);
		if (last?.fixed && next.fixed && scheme.compare(next.introduced!, last.fixed) < 0) {
			if (scheme.compare(next.fixed, last.fixed) > 0) last.fixed = next.fixed;
		} else if (!merged.some((item) => JSON.stringify(item) === JSON.stringify(next))) {
			merged.push({ ...next });
		}
	}
	return merged;
}

export type DotnetAffected = {
	intervals: Interval[];
	/** 영향받는다고만 하고 버전을 적지 않은 계열. 이 계열은 다른 분석으로 채워야 한다. */
	unstated: string[];
	/** 런타임 버전을 적었거나, 버전 없이 영향받는다고 한 계열. SDK 버전만 적은 계열은 없다. */
	covered: string[];
};

/** affected에서 .NET 런타임과 ASP.NET Core 항목만 골라 런타임 버전의 범위로 합친다. */
export function readDotnetAffected(
	entries: readonly ProductEntry[],
	bases: readonly string[],
	scheme: VersionScheme
): DotnetAffected {
	const intervals: Interval[] = [];
	const stated = new Set<string>();
	const unstated = new Set<string>();
	for (const entry of entries) {
		const product = parseDotnetProduct(entry.product ?? '', bases);
		if (!product) continue;
		for (const item of entry.versions ?? []) {
			if (item.status && item.status !== 'affected') continue;
			const raw = item.version ?? '';
			const upper = item.lessThan ?? item.lessThanOrEqual;
			const bound = upper === undefined ? 'unstated' : readBound(upper);
			const lines = [product.series, scheme.normalize(raw)]
				.filter((version) => version !== undefined)
				.map((version) => scheme.line(version))
				.filter((line) => line !== PACKAGE_ONLY_SERIES);
			if (bound === 'sdk') continue;
			const introduced = readStart(raw, product.series);
			if (bound === 'unstated' || !introduced) {
				for (const line of lines) unstated.add(line);
				continue;
			}
			for (const line of lines) stated.add(line);
			if (item.lessThan === undefined) {
				intervals.push({ introduced, lastAffected: bound.version });
			} else if (scheme.compare(introduced, bound.version) < 0) {
				// 정식 버전이 나오기 전에 고친 것(`8.0 이상 8.0.0 미만`)은 범위가 남지 않는다.
				intervals.push({ introduced, fixed: bound.version });
			}
		}
	}
	return {
		intervals: union(intervals, scheme),
		unstated: [...unstated].filter((line) => !stated.has(line)),
		covered: [...new Set([...stated, ...unstated])]
	};
}

/**
 * 보안 공지의 표에서 런타임의 줄. `패키지 | >= 10.0.0, <= 10.0.9 | 10.0.10` 꼴이고, 이름은
 * 런타임 패키지(`Microsoft.NETCore.App.Runtime.win-x64`)나 Linux 압축 파일(`ASP.NET Core 8 ... runtime
 * tarballs`)이다. SDK와 NuGet 패키지의 줄은 이름이 달라 걸리지 않는다.
 */
const RUNTIME_ROW =
	/(?:Microsoft\.(?:NETCore|AspNetCore|WindowsDesktop)\.App\.Runtime|ASP\.NET Core \d+[^|\n]*runtime tarballs)[^|\n]*\|\s*>=\s*(\d+\.\d+\.\d+)[^|\n]*\|\s*\[?(\d+\.\d+\.\d+)/gi;

export function readRuntimeRows(body: string, scheme: VersionScheme): Interval[] {
	// `5.0.0 이상 6.0.9 미만`처럼 앞 계열에서 시작하는 줄이 있다. 고친 버전의 첫 자리부터로 읽는다.
	const rows = [...body.matchAll(RUNTIME_ROW)].map(([, from, fixed]) => {
		const [major] = fixed.split('.');
		return { introduced: from.split('.')[0] === major ? from : `${major}.0.0`, fixed };
	});
	return union(
		rows.filter((row) => scheme.compare(row.introduced, row.fixed) < 0),
		scheme
	);
}

/**
 * CVE 기록은 계열 하나를 통째로 빠뜨리기도 한다(CVE-2026-50646은 .NET 8, 9만 적었고 10도 해당한다).
 * 기록이 런타임 버전을 말하지 않은 계열만 보안 공지의 범위로 채운다. 말한 계열은 기록을 따른다.
 */
export function addOmittedLines(
	affected: DotnetAffected,
	advised: readonly Interval[],
	scheme: VersionScheme
): Interval[] {
	const omitted = advised.filter(
		(interval) => !affected.covered.includes(scheme.line(interval.fixed!))
	);
	return union([...affected.intervals, ...omitted], scheme);
}

/**
 * NVD의 분석 범위 가운데 지정한 계열의 것. 시작이 `2.1`처럼 계열만 적혀 있고 상한이 없으면
 * 어느 버전에서 고쳤는지 알 수 없으므로, 범위가 있는 항목만 받는다.
 */
export function intervalsOfLines(
	analysed: readonly Interval[],
	lines: readonly string[],
	scheme: VersionScheme
): Interval[] {
	return analysed.filter((interval) => {
		const version = interval.introduced ?? interval.fixed ?? interval.lastAffected;
		return version !== undefined && lines.includes(scheme.line(version));
	});
}

/**
 * 기록이 그 계열의 런타임 버전을 적지 않았는지. SDK나 NuGet 패키지만의 취약점이 그렇다.
 * 릴리스의 cve-list에는 이런 번호도 섞여 있어, 표에 없는 번호를 가릴 때 쓴다.
 * 그 계열의 항목이 있으면 그 항목만 보고, 없으면 기록 전체를 본다. 그래서 런타임 버전을 적은 기록이
 * 계열 하나를 빠뜨린 것은 덮지 않는다. 수집이 새 제품 이름을 놓친 경우도 덮지 않게 이름은 넓게 본다.
 */
export function namesNoRuntimeVersion(
	entries: readonly ProductEntry[],
	line: string,
	scheme: VersionScheme
): boolean {
	const stated = entries
		.filter(({ product = '' }) => /^(ASP)?\.NET(?! Framework)/.test(product.trim()))
		.flatMap(({ product = '', versions = [] }) => {
			const series = /\d+\.\d+/.exec(product)?.[0];
			return versions.map((item) => ({
				lines: [series, scheme.normalize(item.version ?? '')]
					.filter((version) => version !== undefined)
					.map((version) => scheme.line(version)),
				runtime: typeof readBound(item.lessThan ?? item.lessThanOrEqual ?? '') === 'object'
			}));
		});
	const own = stated.filter((item) => item.lines.includes(line));
	return !(own.length ? own : stated).some((item) => item.runtime);
}

export type DotnetRelease = {
	'release-version': string;
	runtime?: { version: string } | null;
	'cve-list'?: { 'cve-id': string }[] | null;
};

/**
 * 한 계열의 릴리스 목록(새것이 앞)에서, 그 버전보다 뒤에 나온 릴리스가 고친 CVE.
 * 버전이 목록에 없으면 undefined다. 번호 앞뒤에 빈칸이 섞여 있다.
 */
export function cvesFixedAfter(
	releases: readonly DotnetRelease[],
	version: string
): string[] | undefined {
	const at = releases.findIndex(
		(release) => release['release-version'] === version || release.runtime?.version === version
	);
	if (at < 0) return undefined;
	const ids = releases
		.slice(0, at)
		.flatMap((release) => release['cve-list'] ?? [])
		.map((item) => item['cve-id'].trim());
	return [...new Set(ids)];
}
