import { mavenScheme, withoutDateBuilds } from '#lib/versions/maven.ts';
import { osvBacked, type Ecosystem } from '../ecosystem.ts';
import { HttpError, request } from '../http.ts';
import { pomPath, type LoadPom } from '../maven-bom.ts';

const CENTRAL = 'https://repo1.maven.org/maven2';

/** Maven Central의 폴더 목록 한 줄: `<a href="6.2.8/" ...>6.2.8/</a>   2025-06-12 09:27   -` */
const LISTING_ROW = /<a href="([^"/]+)\/"[^>]*>[^<]*<\/a>\s+(\d{4}-\d{2}-\d{2})/g;

function folderUrl(name: string): string {
	const [group, artifact] = name.split(':');
	return `${CENTRAL}/${group.replaceAll('.', '/')}/${artifact}/`;
}

/** Maven Central의 POM. 없는 것과 답을 받지 못한 것을 가린다. */
export const loadPom: LoadPom = async (coordinate) => {
	try {
		return await (await request(`${CENTRAL}/${pomPath(coordinate)}`)).text();
	} catch (error) {
		if (error instanceof HttpError && error.status === 404) return undefined;
		throw error;
	}
};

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
