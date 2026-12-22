import { composerScheme } from '#lib/versions/composer.ts';
import { osvBacked, type Ecosystem } from '../ecosystem.ts';
import { requestJson } from '../http.ts';

type Metadata = { packages: Record<string, { version: string; time?: string }[]> };

export const packagist: Ecosystem = {
	scheme: () => composerScheme,
	async listReleases(name) {
		const metadata = await requestJson<Metadata>(`https://repo.packagist.org/p2/${name}.json`);
		return {
			releases: (metadata.packages[name] ?? [])
				.filter((entry) => entry.time)
				.map((entry) => ({ version: entry.version, released: entry.time!.slice(0, 10) }))
		};
	},
	registryUrl: (name) => `https://packagist.org/packages/${name}`,
	...osvBacked('Packagist', composerScheme, (a, b) => a.toLowerCase() === b.toLowerCase())
};
