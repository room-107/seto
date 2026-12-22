import semver from 'semver';
import type { VersionScheme } from './scheme.ts';

const PARTIAL = /^v?(\d+)(?:\.(\d+))?$/;

export const npmScheme: VersionScheme = {
	normalize(version) {
		const partial = PARTIAL.exec(version.trim());
		const padded = partial ? `${partial[1]}.${partial[2] ?? 0}.0` : version;
		return semver.valid(padded, { loose: true }) ?? undefined;
	},
	compare: (a, b) => semver.compare(a, b),
	isPrerelease: (version) => semver.prerelease(version) !== null,
	line: (version) => String(semver.major(version))
};
