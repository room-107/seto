import { pep440Scheme } from '#lib/versions/pep440.ts';
import { osvBacked, type Ecosystem } from '../ecosystem.ts';
import { requestJson } from '../http.ts';

type Project = {
	info: { version: string };
	releases: Record<string, { upload_time: string; yanked?: boolean }[]>;
};

/** PyPI는 대소문자와 구분 기호(- _ .)를 가리지 않는다. PEP 503 */
const canonical = (name: string) => name.toLowerCase().replace(/[-_.]+/g, '-');

export const pypi: Ecosystem = {
	scheme: () => pep440Scheme,
	async listReleases(name) {
		const project = await requestJson<Project>(`https://pypi.org/pypi/${name}/json`);
		return {
			latest: project.info.version,
			releases: Object.entries(project.releases)
				.filter(([, files]) => files.length > 0)
				.map(([version, files]) => ({
					version,
					released: files
						.map((file) => file.upload_time)
						.sort()[0]
						.slice(0, 10),
					...(files.every((file) => file.yanked) ? { withdrawn: true as const } : {})
				}))
		};
	},
	registryUrl: (name) => `https://pypi.org/project/${name}/`,
	...osvBacked('PyPI', pep440Scheme, (a, b) => canonical(a) === canonical(b))
};
