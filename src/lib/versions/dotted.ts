import type { VersionScheme } from './scheme.ts';

/** 숫자를 점으로 이은 버전(17.2, 8.0.40, 1.27.4). 데이터베이스·서버에 쓴다. */

const PATTERN = /^v?(\d+(?:\.\d+)*)$/;

const numbers = (version: string) => version.split('.').map(Number);

/** 계열을 정하는 방법만 제품마다 다르다. 기본은 앞의 두 자리다. */
export function dottedScheme(
	line: (parts: number[]) => string = ([major, minor = 0]) => `${major}.${minor}`
): VersionScheme {
	return {
		normalize: (version) => PATTERN.exec(version.trim())?.[1],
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
