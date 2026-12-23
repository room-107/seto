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

/** 같은 번호라도 출처마다 설명이 다를 수 있다. 원문이 다른 번역은 번호 뒤에 지문을 붙여 따로 둔다. */
const variantKey = (sourceId: string, hash: string) => `${sourceId}#${hash}`;

/** 이 원문을 옮긴 번역을 찾는다. 번역한 뒤에 원문이 바뀌었으면 없다. */
export function findTranslation(
	translations: Translations,
	sourceId: string,
	text: Pick<SourceText, 'title' | 'summary'>
): Translation | undefined {
	const hash = sourceHash(text);
	return [translations[sourceId], translations[variantKey(sourceId, hash)]].find(
		(translation) => translation?.source === hash
	);
}

/**
 * 공개 대상의 취약점 원문을 목록 순서대로 모은다. id는 번역 파일의 키다.
 * 같은 번호에서 처음 나온 원문은 출처 번호(sourceId)를, 설명이 다른 원문은 지문을 붙인 키를 쓴다.
 */
export async function loadSourceTexts(): Promise<SourceText[]> {
	const index = await readJson<SiteIndex>(path.join(DATA_DIR, 'index.json'));
	const texts = new Map<string, SourceText>();
	for (const summary of index.packages) {
		for (const vulnerability of allVulnerabilities(await readJson<PackageData>(packageFile(summary)))) {
			const text = { title: vulnerability.title, summary: vulnerability.summary ?? '' };
			const first = texts.get(vulnerability.sourceId);
			const hash = sourceHash(text);
			if (first && sourceHash(first) === hash) continue;
			const id = first ? variantKey(vulnerability.sourceId, hash) : vulnerability.sourceId;
			texts.set(id, { id, ...text });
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
