import type { VersionScheme } from './scheme.ts';

/**
 * JDK 버전. 8은 `8u432-b06`(업데이트 432, 빌드 6), 9부터는 `17.0.13+11`(버전 17.0.13, 빌드 11)로 적는다.
 * 공지와 기록은 빌드 번호 없이 `8u432`, `17.0.13`으로 적는다. 빌드가 없으면 빌드 0으로 본다.
 */

const LEGACY = /^(\d+)u(\d+)(?:-b(\d+(?:\.\d+)*))?$/;
const MODERN = /^(\d+(?:\.\d+)*)(?:\+(\d+(?:\.\d+)*))?$/;

const numbers = (dotted: string) => dotted.split('.').map(Number);

type Parsed = { version: number[]; build: number[] };

function parse(version: string): Parsed | undefined {
	const legacy = LEGACY.exec(version);
	if (legacy) {
		return { version: [Number(legacy[1]), 0, Number(legacy[2])], build: numbers(legacy[3] ?? '0') };
	}
	const modern = MODERN.exec(version);
	return modern ? { version: numbers(modern[1]), build: numbers(modern[2] ?? '0') } : undefined;
}

function compareNumbers(left: number[], right: number[]): number {
	for (let index = 0; index < Math.max(left.length, right.length); index++) {
		const difference = (left[index] ?? 0) - (right[index] ?? 0);
		if (difference !== 0) return difference;
	}
	return 0;
}

const NONE: Parsed = { version: [], build: [] };

/** 빌드 번호를 빼고 견준다. `17.0.21+9`는 공지의 `17.0.21`과 같은 버전이다. */
export function compareWithoutBuild(a: string, b: string): number {
	return compareNumbers((parse(a) ?? NONE).version, (parse(b) ?? NONE).version);
}

export const jdkScheme: VersionScheme = {
	normalize(version) {
		const trimmed = version.trim().replace(/^v/, '');
		return parse(trimmed) ? trimmed : undefined;
	},
	compare: (a, b) =>
		compareWithoutBuild(a, b) || compareNumbers((parse(a) ?? NONE).build, (parse(b) ?? NONE).build),
	isPrerelease: () => false,
	line: (version) => /^\d+/.exec(version)?.[0] ?? version
};
