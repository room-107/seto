import semver from 'semver';
import { npmScheme } from '#lib/versions/npm.ts';
import { osvBacked, type Ecosystem } from '../ecosystem.ts';
import { requestJson } from '../http.ts';

type Packument = {
	'dist-tags'?: { latest?: string };
	versions: Record<string, { dependencies?: Record<string, string> }>;
	time: Record<string, string>;
};

/** 범위(^, ~, workspace:)가 아니라 버전 하나로 적힌 의존 패키지만 고른다. 범위면 설치될 버전을 알 수 없다. */
function pinnedDependencies(dependencies: Record<string, string> = {}) {
	const pinned = Object.entries(dependencies).filter(([, spec]) => semver.valid(spec) === spec);
	return pinned.length ? Object.fromEntries(pinned) : undefined;
}

export const npm: Ecosystem = {
	scheme: () => npmScheme,
	async listReleases(name) {
		const packument = await requestJson<Packument>(
			`https://registry.npmjs.org/${name.replace('/', '%2F')}`
		);
		return {
			latest: packument['dist-tags']?.latest,
			releases: Object.keys(packument.versions)
				.filter((version) => packument.time[version])
				.map((version) => ({
					version,
					released: packument.time[version].slice(0, 10),
					pinned: pinnedDependencies(packument.versions[version].dependencies)
				}))
		};
	},
	registryUrl: (name) => `https://www.npmjs.com/package/${name}`,
	...osvBacked('npm', npmScheme)
};
