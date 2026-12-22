import type { VersionScheme } from './scheme.ts';

/**
 * RubyGems의 버전 순서(Gem::Version).
 * https://docs.ruby-lang.org/en/master/Gem/Version.html
 * 글자가 든 버전은 프리릴리스이고, 같은 자리에서 글자는 숫자보다 낮다.
 */

type Segment = number | string;

const cache = new Map<string, Segment[]>();

function segments(version: string): Segment[] {
	let parsed = cache.get(version);
	if (!parsed) {
		parsed = (version.toLowerCase().match(/\d+|[a-z]+/g) ?? []).map((part) =>
			/^\d/.test(part) ? Number(part) : part
		);
		cache.set(version, parsed);
	}
	return parsed;
}

function compareSegments(a: Segment | undefined, b: Segment | undefined): number {
	const [left, right] = [a ?? 0, b ?? 0];
	if (typeof left === 'number' && typeof right === 'number') return left - right;
	if (typeof left === 'number') return 1;
	if (typeof right === 'number') return -1;
	return left < right ? -1 : left > right ? 1 : 0;
}

export const gemScheme: VersionScheme = {
	normalize(version) {
		const trimmed = version.trim();
		return /^\d+(\.[0-9a-zA-Z]+)*$/.test(trimmed) ? trimmed : undefined;
	},
	compare(a, b) {
		const [left, right] = [segments(a), segments(b)];
		for (let index = 0; index < Math.max(left.length, right.length); index++) {
			const result = compareSegments(left[index], right[index]);
			if (result !== 0) return result;
		}
		return 0;
	},
	isPrerelease: (version) => /[a-z]/i.test(version),
	line: (version) => String(segments(version)[0])
};
