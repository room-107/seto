import type { PackageData } from '#lib/data/types.ts';
import { SCHEMES } from '#lib/versions/index.ts';
import { compareWithoutBuild } from '#lib/versions/jdk.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import { hasFloor, isInRange, parseRange } from './ranges.ts';
import type { Open, Pin } from './types.ts';

/**
 * 적힌 버전을 제품의 버전 목록에서 찾은 결과. candidates는 고를 수 있는 버전이다.
 * - version: 하나로 정해진 버전
 * - floor: 범위로 적혀 있고, 그 범위에 드는 가장 낮은 버전
 * - 나머지: 정해지지 않은 까닭
 */
export type Match =
	| { version: string }
	| { floor: string; candidates: string[] }
	| (Open & { candidates: string[] });

type Listed = Pick<PackageData, 'ecosystem' | 'versions'>;

const schemeOf = ({ ecosystem }: Listed): VersionScheme | undefined => SCHEMES[ecosystem];

/** 목록에 적힌 모양의 차이(`v1.2.0`, `24.0.7+incompatible`)를 뺀 글자. */
const plain = (version: string) => version.replace(/^v(?=\d)/, '').replace(/\+incompatible$/, '');

const findExact = ({ versions }: Listed, spellings: string[]) =>
	versions.find((entry) => spellings.includes(plain(entry.version)))?.version;

const stableVersions = ({ versions }: Listed) =>
	versions.filter((entry) => !entry.prerelease).map((entry) => entry.version);

/** 글자가 같은 버전을 먼저 찾고, 없으면 그 저장소의 규칙으로 같은 버전을 찾는다. */
export function findListed(data: Listed, version: string): string | undefined {
	const wanted = plain(version.trim());
	const exact = findExact(data, [wanted]);
	if (exact) return exact;
	const scheme = schemeOf(data);
	const key = scheme?.normalize(version);
	if (!scheme || key === undefined) return undefined;
	return data.versions.find((entry) => {
		const other = scheme.normalize(entry.version);
		return other !== undefined && scheme.compare(other, key) === 0;
	})?.version;
}

/** `17.0.13`이나 `8u432`로 적힌 JDK. 목록에는 빌드 번호까지 있다. 같은 버전의 빌드는 취약점이 같다. */
function findJdk(data: Listed, version: string): string | undefined {
	const same = data.versions.filter((entry) => {
		const base = entry.version.replace(/(?:\+|-b).*$/, '');
		return base === version && compareWithoutBuild(entry.version, version) === 0;
	});
	const kinds = new Set(same.map((entry) => entry.vulns.join()));
	return kinds.size === 1 ? same[0].version : undefined;
}

/** 태그에서 버전 뒤에 붙는 말 가운데, 떼어 내면 다른 버전이 되는 것. */
const DIFFERENT_BUILD =
	/^(?:rc|alpha|beta|a\d|b\d|m\d|cr\d|pre|preview|milestone|snapshot|dev|nightly|canary|edge|unstable|security|develop|ea\b)/i;

const PRODUCT_PREFIX =
	/^(?:v|version-|release-|ruby-|python-|node-|temurin-|corretto-|openjdk-)(?=\d)/i;

/**
 * 이미지 태그와 버전 파일의 값. `16.1-alpine`은 16.1, `16`과 `16-alpine`은 16.x 가운데 하나다.
 * 목록에 있는 버전과 정확히 맞을 때만 정해진 버전으로 본다.
 */
export function matchTag(data: Listed, written: string): Match {
	const tag = written.trim().replace(PRODUCT_PREFIX, '');
	const all = stableVersions(data);
	if (!/^\d/.test(tag)) return { reason: 'floating', detail: written.trim(), candidates: all };

	const [head, ...rest] = tag.split('-');
	/** 그 앞자리로 시작하는 더 긴 버전. JDK 8은 `8u432`처럼 적는다. */
	const longerThan = (base: string) =>
		all.filter((version) =>
			[`${base}.`, `${base}u`].some((start) => plain(version).startsWith(start))
		);

	// 접미사까지 버전인 것(11.0.6-security-01, 3.8.0.Final)을 먼저 본다. JDK의 태그는 `+` 대신 `_`를 쓴다.
	const withSuffix = rest.length ? [tag, tag.replace('-', '+'), `${head}-${rest[0]}`] : [];
	const exact = findExact(data, withSuffix);
	if (exact) return { version: exact };
	if (rest.length && DIFFERENT_BUILD.test(rest[0])) return { reason: 'unlisted', candidates: all };

	const longer = longerThan(head);
	const same = longer.length ? undefined : findExact(data, [head, head.replace('_', '+')]);
	if (same) return { version: same };

	const precise = head.split('.').length >= 3 || /u\d/.test(head);
	const jdk = precise ? findJdk(data, head) : undefined;
	if (jdk) return { version: jdk };

	// `9.4.54`는 목록의 `9.4.54.v20240208` 하나뿐이면 그 버전이다. 숫자가 더 붙으면 다른 버전이다.
	if (precise && longer.length === 1 && /^\.[A-Za-z]/.test(plain(longer[0]).slice(head.length))) {
		return { version: longer[0] };
	}
	if (longer.length) return { reason: 'series', detail: head, candidates: longer };

	const listed = /^\d+$/.test(head) ? undefined : findListed(data, head);
	return listed ? { version: listed } : { reason: 'unlisted', candidates: all };
}

const lowestOf = (versions: string[], { compare, normalize }: VersionScheme) =>
	versions.reduce((lowest, version) =>
		compare(normalize(version) ?? version, normalize(lowest) ?? lowest) < 0 ? version : lowest
	);

/**
 * 범위로 적힌 버전. 목록에서 범위에 드는 가장 낮은 버전을 찾는다.
 * 아래쪽이 정해지지 않았으면 고르게 하고, 범위에 드는 버전이 없으면 전부 보여준다.
 */
function matchRange(data: Listed, written: string): Match {
	const range = parseRange(written, data.ecosystem);
	const candidates = range
		? data.versions.filter((entry) => isInRange(range, entry)).map(({ version }) => version)
		: [];
	if (!range || !candidates.length) return { reason: 'range', candidates: stableVersions(data) };
	return hasFloor(range)
		? { floor: lowestOf(candidates, range.scheme), candidates }
		: { reason: 'range', candidates };
}

export function matchPin(data: Listed, pin: Pin, written: string): Match {
	switch (pin.kind) {
		case 'version': {
			const version = findListed(data, pin.version);
			return version ? { version } : { reason: 'unlisted', candidates: stableVersions(data) };
		}
		case 'tag':
			return matchTag(data, pin.tag);
		case 'open':
			if (pin.reason === 'range') return matchRange(data, written);
			return {
				reason: pin.reason,
				...(pin.detail === undefined ? {} : { detail: pin.detail }),
				candidates: stableVersions(data)
			};
	}
}
