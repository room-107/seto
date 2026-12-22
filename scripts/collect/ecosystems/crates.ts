import { npmScheme } from '#lib/versions/npm.ts';
import { osvBacked, type Ecosystem, type Release } from '../ecosystem.ts';
import { requestJson } from '../http.ts';

type Page = {
	versions: { num: string; created_at: string; yanked: boolean }[];
	meta: { next_page: string | null };
};

const API = 'https://crates.io/api/v1/crates';

/** Rust 패키지. 버전은 시맨틱 버전이라 npm과 같은 규칙으로 비교한다. 거둬들인(yanked) 버전은 뺀다. */
export const crates: Ecosystem = {
	scheme: () => npmScheme,
	async listReleases(name) {
		const releases: Release[] = [];
		let query: string | null = '?per_page=100';
		while (query) {
			const page: Page = await requestJson<Page>(`${API}/${name}/versions${query}`);
			for (const version of page.versions) {
				if (!version.yanked) releases.push({ version: version.num, released: version.created_at.slice(0, 10) });
			}
			query = page.meta.next_page;
		}
		return { releases };
	},
	registryUrl: (name) => `https://crates.io/crates/${name}`,
	...osvBacked('crates.io', npmScheme)
};
