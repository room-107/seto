/** 번역 도구가 같이 쓰는 부분: 번역할 항목 모으기, 원문 지문, 번역 파일 읽고 쓰기. */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { PackageData, SiteIndex, Vulnerability } from '#lib/data/types.ts';
import { TRANSLATED_LOCALES } from '#lib/i18n/locales.ts';

const ROOT = path.join(import.meta.dirname, '../..');
export const DATA_DIR = path.join(ROOT, 'static/data');

/** 번역하는 언어. 원문은 영어다. 화면이 번역을 받는 언어와 같은 목록이다. */
export const TARGET_LANGUAGES = TRANSLATED_LOCALES;
export type TargetLanguage = (typeof TARGET_LANGUAGES)[number];

export function parseLanguage(value: string | undefined): TargetLanguage {
	const found = TARGET_LANGUAGES.find((language) => language === value);
	if (!found) throw new Error(`언어를 준다: ${TARGET_LANGUAGES.join(', ')}`);
	return found;
}

/** 번역 작업 파일(묶음 입력과 결과). 커밋하지 않는다. */
export const workDir = (language: TargetLanguage) => path.join(ROOT, '.cache/translate', language);
/** 확정된 번역. 커밋한다. */
export const translationFile = (language: TargetLanguage) =>
	path.join(ROOT, 'translations', `${language}.json`);

export type SourceText = { id: string; title: string; summary: string };
/** source는 번역할 때의 원문 지문이다. 원문이 바뀌면 다시 번역한다. */
export type Translation = { source: string; title: string; summary: string };
export type Translations = Record<string, Translation>;

export const sourceHash = (text: Pick<SourceText, 'title' | 'summary'>) =>
	createHash('sha256').update(`${text.title}\n${text.summary}`).digest('hex').slice(0, 12);

export async function readJson<T>(file: string): Promise<T> {
	return JSON.parse(await readFile(file, 'utf8')) as T;
}

export const packageFile = (summary: { ecosystem: string; slug: string }) =>
	path.join(DATA_DIR, `${summary.ecosystem}/${summary.slug}.json`);

export const allVulnerabilities = (data: PackageData): Vulnerability[] => [
	...data.vulnerabilities,
	...data.related.flatMap((related) => related.vulnerabilities)
];

/** 공개 대상의 취약점 원문을 출처 번호(sourceId)마다 하나씩, 목록 순서대로 모은다. */
export async function loadSourceTexts(): Promise<SourceText[]> {
	const index = await readJson<SiteIndex>(path.join(DATA_DIR, 'index.json'));
	const texts = new Map<string, SourceText>();
	for (const summary of index.packages) {
		for (const vulnerability of allVulnerabilities(await readJson<PackageData>(packageFile(summary)))) {
			if (texts.has(vulnerability.sourceId)) continue;
			texts.set(vulnerability.sourceId, {
				id: vulnerability.sourceId,
				title: vulnerability.title,
				summary: vulnerability.summary ?? ''
			});
		}
	}
	return [...texts.values()];
}

export async function readTranslations(language: TargetLanguage): Promise<Translations> {
	try {
		return await readJson<Translations>(translationFile(language));
	} catch {
		return {};
	}
}

/** 항목마다 한 줄로, 번호순으로 쓴다. 바뀐 항목만 diff에 보인다. */
export async function writeTranslations(language: TargetLanguage, translations: Translations) {
	const lines = Object.keys(translations)
		.sort()
		.map((id) => `${JSON.stringify(id)}: ${JSON.stringify(translations[id])}`);
	await mkdir(path.dirname(translationFile(language)), { recursive: true });
	await writeFile(translationFile(language), `{\n${lines.join(',\n')}\n}\n`);
}
