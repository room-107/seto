import { readFile } from 'node:fs/promises';
import type { PackageData, PackageSummary } from '#lib/data/types.ts';
import { FEED_RECORDS_FILE, type FeedRecords } from '#lib/feed/records.ts';
import type { Locale } from '#lib/i18n/index.ts';
import { TRANSLATED_LOCALES } from '#lib/i18n/locales.ts';
import { localize, type TranslatedTexts } from '#lib/view/localize.ts';

const DATA_DIR = 'static/data';

async function readData<T>(path: string): Promise<T> {
	return JSON.parse(await readFile(`${DATA_DIR}/${path}`, 'utf8')) as T;
}

/** 번역 파일은 번역한 항목이 있는 패키지에만 있다. */
async function readTranslations(path: string, locale: Locale): Promise<TranslatedTexts> {
	if (!TRANSLATED_LOCALES.some((translated) => translated === locale)) return {};
	try {
		return await readData<TranslatedTexts>(`i18n/${locale}/${path}`);
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
		throw error;
	}
}

/** 화면이 받는 것과 같은 데이터. 제목이 그 언어로 번역돼 있다. 빌드할 때만 읽는다. */
export async function readLocalizedPackage(
	{ ecosystem, slug }: PackageSummary,
	locale: Locale
): Promise<PackageData> {
	const path = `${ecosystem}/${slug}.json`;
	const [data, texts] = await Promise.all([
		readData<PackageData>(path),
		readTranslations(path, locale)
	]);
	return localize(data, texts);
}

export const readFeedRecords = () => readData<FeedRecords>(FEED_RECORDS_FILE);
