import semver from 'semver';
import type { EcosystemId, VersionEntry } from '#lib/data/types.ts';
import { SCHEMES } from '#lib/versions/index.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import { LIMITS } from './limits.ts';

/** 파일에 적힌 버전 범위를 푼다. 표기의 뜻은 생태계마다 다르다. */

const HOLDS = {
	'>=': (order: number) => order >= 0,
	'>': (order: number) => order > 0,
	'<=': (order: number) => order <= 0,
	'<': (order: number) => order < 0,
	'==': (order: number) => order === 0,
	'!=': (order: number) => order !== 0
};

type Operator = keyof typeof HOLDS;
type Bound = { operator: Operator; version: string };

/** ways는 `||`로 나뉜 갈래다. 한 갈래의 경계를 모두 지키면 범위에 든다. */
export type Range = { scheme: VersionScheme; ways: Bound[][] };

/** Cargo에서 `1.2`는 `^1.2`고, 쉼표는 둘 다 지키라는 뜻이다. */
export const cargoRange = (requirement: string): string =>
	requirement
		.split(',')
		.map((part) => (/^\s*\d/.test(part) ? `^${part.trim()}` : part.trim()))
		.join(' ');

function readSemver(text: string): Bound[][] | undefined {
	try {
		return new semver.Range(text).set.map((way) =>
			way
				// `*`는 경계가 없다.
				.filter(({ value }) => value)
				.map(({ operator, semver: { version } }) => ({
					operator: operator === '' || operator === '=' ? '==' : operator,
					version
				}))
		);
	} catch {
		return undefined;
	}
}

/** `[1.0,2.0)`과 `(,1.0],[1.2,)`. Gradle은 `[1.0,2.0[`처럼 바깥으로 연 꺾쇠도 쓴다. */
const INTERVAL = /([[(\]])\s*([\w.+-]*)\s*(?:(,)\s*([\w.+-]*)\s*)?([\])[])\s*(?:,\s*|$)/g;

function readIntervals(text: string): Bound[][] | undefined {
	const found = [...text.matchAll(INTERVAL)];
	if (found.map(([whole]) => whole).join('') !== text) return undefined;
	return found.map(([, open, from, comma, to, close]): Bound[] => {
		if (!comma) return [{ operator: '==', version: from }];
		return [
			...(from ? [{ operator: open === '[' ? '>=' : '>', version: from } as const] : []),
			...(to ? [{ operator: close === ']' ? '<=' : '<', version: to } as const] : [])
		];
	});
}

const COMPARATOR =
	/^(\^|~>|~=|~|>=|<=|!=|={1,3}|>|<)?v?(\d+(?:\.\d+)*)(?:((?:\.[xX*+])+)|((?:[-+._]?[A-Za-z]|[-+]\d)[\w.+-]*))?$/;

/** 자리 하나를 올린 버전. `1.2.3`의 첫 자리를 올리면 `2`다. */
const bump = (parts: string[], at: number) =>
	[...parts.slice(0, at), String(Number(parts[at]) + 1)].join('.');

function readComparator(text: string, ecosystem: EcosystemId): Bound[] | undefined {
	const match = COMPARATOR.exec(text);
	if (!match) return undefined;
	const [, operator = '', numbers, wild, suffix = ''] = match;
	const version = numbers + suffix;
	const parts = numbers.split('.');
	/** at 자리까지는 그대로고 그 뒤만 오를 수 있다. */
	const within = (at: number): Bound[] => [
		{ operator: '>=', version },
		{ operator: '<', version: bump(parts, Math.min(Math.max(at, 0), parts.length - 1)) }
	];
	switch (operator) {
		case '':
		case '=':
		case '==':
		case '===':
			return wild ? within(parts.length - 1) : [{ operator: '==', version }];
		case '^':
			return within(parts.findIndex((part) => part !== '0'));
		case '~':
			// Composer의 `~`는 마지막 자리만 풀어 준다.
			return within(ecosystem === 'packagist' ? parts.length - 2 : 1);
		case '~=':
		case '~>':
			return within(parts.length - 2);
		default:
			return [{ operator: operator as Operator, version }];
	}
}

function readComparators(text: string, ecosystem: EcosystemId): Bound[][] | undefined {
	const ways = text.split(/\|\|?/).map((way) => {
		const bounds = way
			.replace(/(\S+)\s+-\s+(\S+)/, '>=$1 <=$2')
			.replace(/([~^<>=!])\s+/g, '$1')
			.split(/[\s,]+/)
			.filter(Boolean)
			.map((part) => readComparator(part, ecosystem));
		return bounds.length && bounds.every((bound) => bound !== undefined)
			? bounds.flat()
			: undefined;
	});
	return ways.every((way) => way !== undefined) ? ways : undefined;
}

/** 다 풀지 못하면 undefined다. 일부만 읽으면 범위가 달라진다. */
export function parseRange(written: string, ecosystem: EcosystemId): Range | undefined {
	const scheme = SCHEMES[ecosystem];
	const text = written.trim();
	// 한도에 닿은 글은 뒤가 잘렸을 수 있다.
	if (!scheme || written.length >= LIMITS.written) return undefined;
	const ways =
		ecosystem === 'npm'
			? readSemver(text)
			: ecosystem === 'crates'
				? readSemver(cargoRange(text))
				: /^[[(\]]/.test(text)
					? readIntervals(text)
					: readComparators(text, ecosystem);
	const known = ways?.flat().every(({ version }) => scheme.normalize(version) !== undefined);
	return ways && known ? { scheme, ways } : undefined;
}

function holds({ operator, version }: Bound, other: string, scheme: VersionScheme): boolean {
	const [key, bound] = [scheme.normalize(other), scheme.normalize(version)];
	return key !== undefined && bound !== undefined && HOLDS[operator](scheme.compare(key, bound));
}

/** 시험판 표기와 끝의 0을 뺀 번호. `1.4.0-rc.1`과 `1.4`는 같다. */
const numberOf = (version: string) =>
	(/\d+(?:\.\d+)*/.exec(version)?.[0] ?? '').replace(/(?:^|\.)0(?:\.0)*$/, '');

/** 아래쪽을 정하는 경계. `>=0`은 `*`와 같아 정한 것이 아니다. */
const isLower = ({ operator, version }: Bound) =>
	(operator === '>=' || operator === '>' || operator === '==') && numberOf(version) !== '';

/** 시험판은 범위가 그 번호의 시험판에서 시작할 때만 든다(`^1.4.5-lts.1`의 1.4.5-lts.2). */
export function isInRange(
	{ scheme, ways }: Range,
	{ version, prerelease }: Pick<VersionEntry, 'version' | 'prerelease'>
): boolean {
	const startsAt = (bound: Bound) =>
		isLower(bound) &&
		scheme.isPrerelease(bound.version) &&
		numberOf(bound.version) === numberOf(version);
	return ways.some(
		(way) =>
			(!prerelease || way.some(startsAt)) && way.every((bound) => holds(bound, version, scheme))
	);
}

/** 가장 낮은 버전을 말할 수 있는 범위인지. `*`와 `<5`는 아니다. */
export const hasFloor = ({ ways }: Range): boolean => ways.every((way) => way.some(isLower));

/** 버전 목록이 없을 때 범위의 글만 보고 아는 가장 낮은 버전. `>1.2`처럼 적힌 버전이 범위 밖이면 알 수 없다. */
export function writtenFloor({ scheme, ways }: Range): string | undefined {
	const floors = ways.map(
		(way) =>
			way.find((bound) => isLower(bound) && way.every((each) => holds(each, bound.version, scheme)))
				?.version
	);
	if (!floors.every((floor) => floor !== undefined)) return undefined;
	const [lowest] = floors.flatMap((floor) => scheme.normalize(floor) ?? []).toSorted(scheme.compare);
	return lowest;
}

/** `1.2`와 `1.2.3`처럼 버전으로도 읽히는 범위를, 뜻이 같고 범위로만 읽히는 글로 바꾼다. */
export function explicitRange(written: string, ecosystem: EcosystemId): string {
	if (ecosystem === 'crates') return cargoRange(written);
	return ecosystem === 'npm' ? `${written}.x` : `=${written}`;
}
