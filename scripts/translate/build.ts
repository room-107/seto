/**
 * 확정된 번역(translations/{언어}.json)에서 화면이 받는 패키지별 번역 파일을 만든다.
 *   node scripts/translate/build.ts
 * static/data/i18n/{언어}/{종류}/{이름}.json 에 출처 번호마다 { title, summary }를 쓴다.
 * 원문이 번역한 뒤에 바뀐 항목은 넣지 않는다. 그 항목은 화면에 원문이 나온다.
 */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { PackageData, SiteIndex } from '#lib/data/types.ts';
import {
	DATA_DIR,
	TARGET_LANGUAGES,
	allVulnerabilities,
	packageFile,
	readJson,
	readTranslations,
	sourceHash,
	type TargetLanguage
} from './shared.ts';

export type BuildResult = { language: TargetLanguage; translated: number; total: number };

export async function buildTranslatedFiles(): Promise<BuildResult[]> {
	const index = await readJson<SiteIndex>(path.join(DATA_DIR, 'index.json'));
	const results: BuildResult[] = [];
	for (const language of TARGET_LANGUAGES) {
		const translations = await readTranslations(language);
		const base = path.join(DATA_DIR, 'i18n', language);
		// 대상에서 빠진 패키지의 파일이 남지 않게 통째로 다시 만든다.
		await rm(base, { recursive: true, force: true });
		let translated = 0;
		let total = 0;
		for (const summary of index.packages) {
			const data = await readJson<PackageData>(packageFile(summary));
			const texts: Record<string, { title: string; summary: string }> = {};
			for (const vulnerability of allVulnerabilities(data)) {
				const found = translations[vulnerability.sourceId];
				const source = { title: vulnerability.title, summary: vulnerability.summary ?? '' };
				if (!found || found.source !== sourceHash(source)) continue;
				texts[vulnerability.sourceId] = { title: found.title, summary: found.summary };
			}
			const wanted = new Set(allVulnerabilities(data).map((vulnerability) => vulnerability.sourceId));
			total += wanted.size;
			translated += Object.keys(texts).length;
			if (!Object.keys(texts).length) continue;
			const file = path.join(base, `${summary.ecosystem}/${summary.slug}.json`);
			await mkdir(path.dirname(file), { recursive: true });
			await writeFile(file, JSON.stringify(texts));
		}
		results.push({ language, translated, total });
	}
	return results;
}

if (import.meta.main) {
	for (const { language, translated, total } of await buildTranslatedFiles()) {
		console.log(`${language}: 화면용 번역 ${translated}/${total}건`);
	}
}
