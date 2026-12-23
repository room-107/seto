/**
 * 수집해 둔 데이터에서 권장 버전만 다시 계산한다. 규칙(judge/safe.ts)을 바꿨을 때 다시 수집하지 않고 쓴다.
 *   node scripts/recommend.ts
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { PackageData, SiteIndex } from '#lib/data/types.ts';
import { withSaferVersions } from '#lib/judge/safe.ts';
import { SCHEMES } from '#lib/versions/index.ts';

const DATA_DIR = path.join(import.meta.dirname, '../static/data');

const { packages } = JSON.parse(
	await readFile(path.join(DATA_DIR, 'index.json'), 'utf8')
) as SiteIndex;
let changed = 0;
for (const { ecosystem, slug, latest } of packages) {
	const file = path.join(DATA_DIR, ecosystem, `${slug}.json`);
	const before = await readFile(file, 'utf8');
	const data = JSON.parse(before) as PackageData;
	const versions = withSaferVersions(data.versions, latest, SCHEMES[ecosystem]);
	const after = JSON.stringify({ ...data, versions } satisfies PackageData);
	if (after === before) continue;
	await writeFile(file, after);
	changed++;
}
console.log(`패키지 ${packages.length}개 가운데 ${changed}개의 권장 버전이 달라졌다`);
