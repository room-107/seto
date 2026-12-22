import type { VersionScheme } from './scheme.ts';

/** PEP 440의 버전 순서. https://peps.python.org/pep-0440/ */

const PATTERN =
	/^v?(?:(\d+)!)?(\d+(?:\.\d+)*)(?:[-_.]?(a|b|c|rc|alpha|beta|pre|preview)[-_.]?(\d+)?)?(?:-(\d+)|[-_.]?(post|rev|r)[-_.]?(\d+)?)?(?:[-_.]?(dev)[-_.]?(\d+)?)?(?:\+[a-z0-9]+(?:[-_.][a-z0-9]+)*)?$/i;

const PRE_RANKS: Record<string, number> = {
	a: 0,
	alpha: 0,
	b: 1,
	beta: 1,
	c: 2,
	rc: 2,
	pre: 2,
	preview: 2
};

type Parsed = {
	epoch: number;
	release: number[];
	/** [단계, 번호]. 없으면 정식이다. */
	pre?: [number, number];
	post?: number;
	dev?: number;
};

const cache = new Map<string, Parsed | undefined>();

function parse(version: string): Parsed | undefined {
	if (cache.has(version)) return cache.get(version);
	const match = PATTERN.exec(version.trim());
	const parsed: Parsed | undefined = match
		? {
				epoch: Number(match[1] ?? 0),
				release: match[2].split('.').map(Number),
				pre: match[3] ? [PRE_RANKS[match[3].toLowerCase()], Number(match[4] ?? 0)] : undefined,
				post: match[5] !== undefined ? Number(match[5]) : match[6] ? Number(match[7] ?? 0) : undefined,
				dev: match[8] ? Number(match[9] ?? 0) : undefined
			}
		: undefined;
	cache.set(version, parsed);
	return parsed;
}

/** 정식 앞뒤 순서: dev만 붙은 것 < a < b < rc < 정식 < post */
function phase(parsed: Parsed): [number, number] {
	if (parsed.pre) return parsed.pre;
	if (parsed.post === undefined && parsed.dev !== undefined) return [-1, 0];
	return [3, 0];
}

function compareLists(a: number[], b: number[]): number {
	for (let index = 0; index < Math.max(a.length, b.length); index++) {
		const difference = (a[index] ?? 0) - (b[index] ?? 0);
		if (difference !== 0) return difference;
	}
	return 0;
}

/** dev가 붙으면 붙지 않은 같은 버전보다 낮다. */
function compareDev(a: number | undefined, b: number | undefined): number {
	if (a === undefined || b === undefined) return a === b ? 0 : a === undefined ? 1 : -1;
	return a - b;
}

export const pep440Scheme: VersionScheme = {
	normalize(version) {
		const trimmed = version.trim().toLowerCase();
		return parse(trimmed) ? trimmed : undefined;
	},
	compare(a, b) {
		const [left, right] = [parse(a), parse(b)];
		if (!left || !right) return 0;
		return (
			left.epoch - right.epoch ||
			compareLists(left.release, right.release) ||
			compareLists(phase(left), phase(right)) ||
			(left.post ?? -1) - (right.post ?? -1) ||
			compareDev(left.dev, right.dev)
		);
	},
	isPrerelease(version) {
		const parsed = parse(version);
		return Boolean(parsed && (parsed.pre || parsed.dev !== undefined));
	},
	line: (version) => String(parse(version)?.release[0] ?? '')
};
