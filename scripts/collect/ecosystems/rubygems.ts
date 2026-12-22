import { gemScheme } from '#lib/versions/gem.ts';
import { osvBacked, type Ecosystem } from '../ecosystem.ts';
import { requestJson } from '../http.ts';

type GemVersion = { number: string; created_at: string };

export const rubygems: Ecosystem = {
	scheme: () => gemScheme,
	async listReleases(name) {
		const versions = await requestJson<GemVersion[]>(
			`https://rubygems.org/api/v1/versions/${name}.json`
		);
		return {
			releases: versions.map((version) => ({
				version: version.number,
				released: version.created_at.slice(0, 10)
			}))
		};
	},
	registryUrl: (name) => `https://rubygems.org/gems/${name}`,
	...osvBacked('RubyGems', gemScheme)
};
