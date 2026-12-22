import semver from 'semver';
import type { VersionScheme } from './scheme.ts';

/**
 * NuGet 버전. 숫자는 네 자리까지(4.3.0.1)고, 붙임표 뒤는 프리릴리스다.
 * https://learn.microsoft.com/nuget/concepts/package-versioning
 */

const PATTERN = /^(\d+(?:\.\d+){0,3})(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

type Parsed = { numbers: number[]; label?: string };

function parse(version: string): Parsed | undefined {
	const match = PATTERN.exec(version.trim());
	if (!match) return undefined;
	return { numbers: match[1].split('.').map(Number), label: match[2]?.toLowerCase() };
}

export const nugetScheme: VersionScheme = {
	normalize(version) {
		const parsed = parse(version);
		if (!parsed) return undefined;
		const numbers = [...parsed.numbers, 0, 0, 0].slice(0, Math.max(3, parsed.numbers.length));
		// 네 번째 자리가 0이면 세 자리와 같은 버전이다(4.3.0.0 = 4.3.0).
		if (numbers.length === 4 && numbers[3] === 0) numbers.pop();
		return `${numbers.join('.')}${parsed.label ? `-${parsed.label}` : ''}`;
	},
	compare(a, b) {
		const [left, right] = [parse(a), parse(b)];
		if (!left || !right) return 0;
		for (let index = 0; index < 4; index++) {
			const difference = (left.numbers[index] ?? 0) - (right.numbers[index] ?? 0);
			if (difference !== 0) return difference;
		}
		if (left.label === right.label) return 0;
		if (!left.label) return 1;
		if (!right.label) return -1;
		return semver.compare(`0.0.0-${left.label}`, `0.0.0-${right.label}`, { loose: true });
	},
	isPrerelease: (version) => Boolean(parse(version)?.label),
	line: (version) => String(parse(version)?.numbers[0] ?? '')
};
