import { parseRustsec, type RustsecAdvisory } from '#lib/judge/rustsec.ts';
import { request } from './http.ts';

const REPOSITORY = 'rustsec/advisory-db';
const PACKAGES = ['std', 'rustdoc', 'cargo'];

const githubHeaders = {
	accept: 'application/vnd.github+json',
	...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {})
};

let loading: Promise<RustsecAdvisory[]> | undefined;

export function loadRustsecAdvisories(): Promise<RustsecAdvisory[]> {
	loading ??= (async () => {
		const listings = await Promise.all(
			PACKAGES.map(async (name) => {
				const url = `https://api.github.com/repos/${REPOSITORY}/contents/rust/${name}`;
				return (await (await request(url, { headers: githubHeaders })).json()) as { path: string }[];
			})
		);
		const files = await Promise.all(
			listings.flat().map(async (file) =>
				(await request(`https://raw.githubusercontent.com/${REPOSITORY}/main/${file.path}`)).text()
			)
		);
		return files.map(parseRustsec).filter((advisory) => advisory !== undefined);
	})();
	return loading;
}
