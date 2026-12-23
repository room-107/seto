import semver from 'semver';
import { npmScheme } from '#lib/versions/npm.ts';
import { osvBacked, type Ecosystem } from '../ecosystem.ts';
import { withGithubProducts } from '../github-product.ts';
import { requestJson } from '../http.ts';

type Packument = {
	'dist-tags'?: { latest?: string };
	versions: Record<string, { dependencies?: Record<string, string>; deprecated?: string | boolean }>;
	time: Record<string, string>;
};

/** 범위(^, ~, workspace:)가 아니라 버전 하나로 적힌 의존 패키지만 고른다. 범위면 설치될 버전을 알 수 없다. */
function pinnedDependencies(dependencies: Record<string, string> = {}) {
	const pinned = Object.entries(dependencies).filter(([, spec]) => semver.valid(spec) === spec);
	return pinned.length ? Object.fromEntries(pinned) : undefined;
}

const registry: Ecosystem = {
	scheme: () => npmScheme,
	async listReleases(name) {
		const packument = await requestJson<Packument>(
			`https://registry.npmjs.org/${name.replace('/', '%2F')}`
		);
		const latest = packument['dist-tags']?.latest;
		const deprecated = (version: string) => Boolean(packument.versions[version]?.deprecated);
		// 패키지 전체가 중단되면 모든 버전에 표시가 붙는다. 그때는 버전을 가리는 표시가 아니다.
		const discontinued = latest !== undefined && deprecated(latest);
		return {
			latest,
			releases: Object.keys(packument.versions)
				.filter((version) => packument.time[version])
				.map((version) => ({
					version,
					released: packument.time[version].slice(0, 10),
					...(deprecated(version) && !discontinued ? { withdrawn: true as const } : {}),
					pinned: pinnedDependencies(packument.versions[version].dependencies)
				}))
		};
	},
	registryUrl: (name) => `https://www.npmjs.com/package/${name}`,
	...osvBacked('npm', npmScheme)
};

export const npm = withGithubProducts(registry, {
	ecosystem: 'npm',
	osvEcosystem: 'npm',
	scheme: npmScheme
});
