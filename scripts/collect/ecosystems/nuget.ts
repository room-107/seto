import { nugetScheme } from '#lib/versions/nuget.ts';
import { osvBacked, type Ecosystem, type Release } from '../ecosystem.ts';
import { requestJson } from '../http.ts';

type Leaf = { catalogEntry: { version: string; published: string; listed?: boolean } };
type Page = { '@id': string; items?: Leaf[] };
type Index = { items: Page[] };

const REGISTRATION = 'https://api.nuget.org/v3/registration5-gz-semver2';

/** .NET 패키지. 목록에서 내린(unlisted) 버전은 출시일이 1900년으로 적혀 있어 뺀다. */
export const nuget: Ecosystem = {
	scheme: () => nugetScheme,
	async listReleases(name) {
		const index = await requestJson<Index>(`${REGISTRATION}/${name.toLowerCase()}/index.json`);
		const pages = await Promise.all(
			index.items.map(async (page) => page.items ?? (await requestJson<Page>(page['@id'])).items ?? [])
		);
		const releases: Release[] = pages
			.flat()
			.map((leaf) => leaf.catalogEntry)
			.filter((entry) => entry.listed !== false && !entry.published.startsWith('1900'))
			.map((entry) => ({ version: entry.version, released: entry.published.slice(0, 10) }));
		return { releases };
	},
	registryUrl: (name) => `https://www.nuget.org/packages/${name}`,
	...osvBacked('NuGet', nugetScheme, (a, b) => a.toLowerCase() === b.toLowerCase())
};
