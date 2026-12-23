import type { VersionScheme } from './scheme.ts';

/**
 * Maven의 버전 순서(ComparableVersion)를 따른다.
 * https://maven.apache.org/pom.html#version-order-specification
 * 구분자(. - _)와 숫자·문자 경계에서 토막을 내고, 한 토막씩 비교한다.
 */

type Token = number | string;

const RELEASE_RANK = 5;

const QUALIFIER_RANKS: Record<string, number> = {
	alpha: 0,
	beta: 1,
	milestone: 2,
	rc: 3,
	cr: 3,
	snapshot: 4,
	'': RELEASE_RANK,
	ga: RELEASE_RANK,
	final: RELEASE_RANK,
	release: RELEASE_RANK,
	sp: 6
};

/** 숫자가 바로 뒤따를 때만 줄임말로 본다. */
const SHORT_QUALIFIERS: Record<string, string> = { a: 'alpha', b: 'beta', m: 'milestone' };

const PRERELEASE = /^(alpha|beta|milestone|rc|cr|snapshot|pr|pre|preview|dev|ea)$/;

/** 번호 끝에 붙는 실행 환경. `33.4.0-android`, `12.8.1.jre11`, `42.2.29.jre7`. */
const VARIANT = /[.\-_]((?:jre|jdk|java|jdbc|android|graal)\d*)$/i;

const cache = new Map<string, Token[]>();

function tokenize(version: string): Token[] {
	const cached = cache.get(version);
	if (cached) return cached;
	const parts = version.toLowerCase().match(/\d+|[a-z]+/g) ?? [];
	const tokens = parts.map((part, index): Token => {
		if (/^\d/.test(part)) return Number(part);
		const next = parts[index + 1];
		return next !== undefined && /^\d/.test(next) ? (SHORT_QUALIFIERS[part] ?? part) : part;
	});
	cache.set(version, tokens);
	return tokens;
}

/** 모르는 단어는 알려진 단어 뒤에 사전순으로 온다. */
function compareQualifiers(a: string, b: string): number {
	const [rankA, rankB] = [QUALIFIER_RANKS[a], QUALIFIER_RANKS[b]];
	if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
	if (rankA !== undefined) return -1;
	if (rankB !== undefined) return 1;
	return a < b ? -1 : a > b ? 1 : 0;
}

function compareTokens(a: Token | undefined, b: Token | undefined): number {
	if (typeof a === 'number') {
		if (typeof b === 'number') return a - b;
		return b === undefined ? a : 1;
	}
	if (typeof b === 'number') return -compareTokens(b, a);
	return compareQualifiers(a ?? '', b ?? '');
}

export const mavenScheme: VersionScheme = {
	normalize(version) {
		const trimmed = version.trim();
		return /^\d/.test(trimmed) ? trimmed : undefined;
	},
	compare(a, b) {
		const [tokensA, tokensB] = [tokenize(a), tokenize(b)];
		for (let index = 0; index < Math.max(tokensA.length, tokensB.length); index++) {
			const result = compareTokens(tokensA[index], tokensB[index]);
			if (result !== 0) return result;
		}
		return 0;
	},
	isPrerelease: (version) =>
		tokenize(version).some((token) => typeof token === 'string' && PRERELEASE.test(token)),
	line: (version) => String(tokenize(version)[0]),
	variant: (version) => VARIANT.exec(version)?.[1].toLowerCase()
};
