import { readFile } from 'node:fs/promises';
import type { PackageData, PackageSummary, SiteIndex } from '#lib/data/types.ts';
import { byName } from '#lib/view/packages.ts';

/** 수집 스크립트가 쓴 목록을 이름의 알파벳순으로. 빌드할 때만 읽어 화면마다 순서가 같다. */
export async function readSiteIndex(): Promise<SiteIndex> {
	const index = JSON.parse(await readFile('static/data/index.json', 'utf8')) as SiteIndex;
	return { ...index, packages: index.packages.toSorted(byName) };
}

/** 제품마다, 같은 번호로 함께 배포되어 버전 표에 건수가 있는 관련 패키지의 이름. */
export async function readLockstep(
	packages: Pick<PackageSummary, 'ecosystem' | 'slug' | 'related'>[]
): Promise<Map<string, string[]>> {
	const found = await Promise.all(
		packages
			.filter(({ related }) => related.count)
			.map(async ({ ecosystem, slug }): Promise<[string, string[]]> => {
				const text = await readFile(`static/data/${ecosystem}/${slug}.json`, 'utf8');
				const { related } = JSON.parse(text) as PackageData;
				return [slug, related.filter(({ lockstep }) => lockstep).map(({ name }) => name)];
			})
	);
	return new Map(found);
}
