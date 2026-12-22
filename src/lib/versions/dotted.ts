import type { VersionScheme } from './scheme.ts';

/** 숫자를 점으로 이은 버전(17.2, 8.0.40, 1.27.4). 데이터베이스·서버에 쓴다. */

const PATTERN = /^v?(\d+(?:\.\d+)*)$/;
/** `3.14.0a1`, `3.14.5rc1`처럼 시험판 표시가 붙은 버전. 숫자 부분만 본다. */
const WITH_PRERELEASE = /^v?(\d+(?:\.\d+)*)(?:(?:a|b|rc)\d+)?$/;

const numbers = (version: string) => version.split('.').map(Number);

/**
 * 계열을 정하는 방법만 제품마다 다르다. 기본은 앞의 두 자리다.
 * stripPrerelease를 켜면 시험판 표시를 떼고 읽는다. Python은 영향 범위의 경계를 `3.14.0a1 이상
 * 3.14.5rc1 미만`처럼 시험판으로 적는데, 표에는 정식 버전만 있으므로 3.14.0 이상 3.14.5 미만과 같다.
 */
export function dottedScheme(
	line: (parts: number[]) => string = ([major, minor = 0]) => `${major}.${minor}`,
	options: { stripPrerelease?: boolean } = {}
): VersionScheme {
	const pattern = options.stripPrerelease ? WITH_PRERELEASE : PATTERN;
	return {
		normalize: (version) => pattern.exec(version.trim())?.[1],
		compare(a, b) {
			const [left, right] = [numbers(a), numbers(b)];
			for (let index = 0; index < Math.max(left.length, right.length); index++) {
				const difference = (left[index] ?? 0) - (right[index] ?? 0);
				if (difference !== 0) return difference;
			}
			return 0;
		},
		isPrerelease: () => false,
		line: (version) => line(numbers(version))
	};
}
