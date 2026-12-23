import { mavenScheme, withoutDateBuilds } from '#lib/versions/maven.ts';
import { osvBacked, type Ecosystem } from '../ecosystem.ts';
import { request } from '../http.ts';

/** Maven Central의 폴더 목록 한 줄: `<a href="6.2.8/" ...>6.2.8/</a>   2025-06-12 09:27   -` */
const LISTING_ROW = /<a href="([^"/]+)\/"[^>]*>[^<]*<\/a>\s+(\d{4}-\d{2}-\d{2})/g;

function folderUrl(name: string): string {
	const [group, artifact] = name.split(':');
	return `https://repo1.maven.org/maven2/${group.replaceAll('.', '/')}/${artifact}/`;
}

export const maven: Ecosystem = {
	scheme: () => mavenScheme,
	async listReleases(name) {
		const html = await (await request(folderUrl(name))).text();
		return {
			releases: withoutDateBuilds(
				[...html.matchAll(LISTING_ROW)].map(([, version, released]) => ({ version, released }))
			)
		};
	},
	registryUrl: (name) => `https://central.sonatype.com/artifact/${name.replace(':', '/')}`,
	...osvBacked('Maven', mavenScheme)
};
