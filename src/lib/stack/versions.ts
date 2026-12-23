import type { PackageData } from '#lib/data/types.ts';
import { SCHEMES } from '#lib/versions/index.ts';
import { compareWithoutBuild } from '#lib/versions/jdk.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import type { Open, Pin } from './types.ts';

/** 적힌 버전을 제품의 버전 목록에서 찾은 결과. 하나로 정해지지 않으면 까닭과 고를 수 있는 버전이 있다. */
export type Match = { version: string } | (Open & { candidates: string[] });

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

type Bound = { operator: string; version: string };

const OPERATOR =
	/(\^|~>|~=|~|>=|<=|!=|==|=|>|<)?\s*v?(\d+(?:\.(?:\d+|[xX*]))*(?:[-+.]?[A-Za-z][\w.+-]*)?|\d+)/g;

/** 자리 하나를 올린 버전. `1.2.3`의 첫 자리를 올리면 `2`다. */
const bump = (parts: string[], at: number) =>
	[...parts.slice(0, at), String(Number(parts[at] ?? 0) + 1)].join('.');

/** `^1.2`, `~> 7.1`, `>=2,<3`을 위아래 경계로 푼다. 풀 줄 모르는 표기가 있으면 undefined다. */
function boundsOf(range: string, ecosystem: Listed['ecosystem']): Bound[] | undefined {
	if (/\|\||\s-\s|[[\]()]/.test(range)) return undefined;
	const bounds: Bound[] = [];
	for (const [, written = '', version] of range.matchAll(OPERATOR)) {
		// Cargo는 숫자만 적으면 `^`고, Composer의 `~`는 마지막 자리만 풀어 준다.
		const operator =
			ecosystem === 'crates' && !written
				? '^'
				: ecosystem === 'packagist' && written === '~'
					? '~>'
					: written;
		const wild = /\.[xX*]/.exec(version);
		const base = wild ? version.slice(0, wild.index) : version;
		const parts = base
			.split(/[-+]/)[0]
			.split('.')
			.filter((part) => /^\d+$/.test(part));
		if (!parts.length) return undefined;
		const upTo = (at: number) =>
			bounds.push({ operator: '>=', version: base }, { operator: '<', version: bump(parts, at) });
		const firstNonZero = Math.max(
			0,
			parts.findIndex((part) => part !== '0')
		);
		if (wild) upTo(parts.length - 1);
		else if (operator === '^') upTo(Math.min(firstNonZero, parts.length - 1));
		else if (operator === '~') upTo(Math.min(1, parts.length - 1));
		else if (operator === '~=' || operator === '~>') upTo(Math.max(0, parts.length - 2));
		else if (operator === '' || operator === '=' || operator === '==') {
			if (parts.length >= 3) bounds.push({ operator: '==', version: base });
			else upTo(parts.length - 1);
		} else bounds.push({ operator, version: base });
	}
	return bounds.length ? bounds : undefined;
}

/** 적힌 범위에 드는 버전만 고르게 한다. 범위를 다 풀지 못하면 전부 보여준다. */
export function candidatesIn(data: Listed, range: string): string[] {
	const all = stableVersions(data);
	const scheme = schemeOf(data);
	const bounds = boundsOf(range, data.ecosystem);
	if (!scheme || !bounds) return all;
	const tests = bounds.map(({ operator, version }) => ({
		operator,
		key: scheme.normalize(version)
	}));
	if (tests.some(({ key }) => key === undefined)) return all;
	const fitting = all.filter((version) => {
		const key = scheme.normalize(version);
		if (key === undefined) return false;
		return tests.every((test) => {
			const order = scheme.compare(key, test.key as string);
			switch (test.operator) {
				case '>=':
					return order >= 0;
				case '>':
					return order > 0;
				case '<=':
					return order <= 0;
				case '<':
					return order < 0;
				case '!=':
					return order !== 0;
				default:
					return order === 0;
			}
		});
	});
	return fitting.length ? fitting : all;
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
			return {
				reason: pin.reason,
				...(pin.detail === undefined ? {} : { detail: pin.detail }),
				candidates: pin.reason === 'range' ? candidatesIn(data, written) : stableVersions(data)
			};
	}
}
