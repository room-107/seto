import { error } from '@sveltejs/kit';
import { toChannel } from '#lib/feed/channel.ts';
import { toRss } from '#lib/feed/rss.ts';
import { LOCALES, MESSAGES } from '#lib/i18n/index.ts';
import { readFeedRecords, readLocalizedPackage } from '#lib/server/feed.ts';
import { readSiteIndex } from '#lib/server/site-index.ts';
import type { EntryGenerator, RequestHandler } from './$types';

export const prerender = true;

export const entries: EntryGenerator = async () => {
	const { packages } = await readSiteIndex();
	return LOCALES.flatMap((lang) => packages.map(({ slug }) => ({ lang, slug })));
};

/** 새 취약점 RSS 피드. 번역한 제목과 그 언어의 화면으로 가는 링크를 담아 언어마다 하나씩 만든다. */
export const GET: RequestHandler = async ({ params: { lang, slug } }) => {
	const { packages } = await readSiteIndex();
	const summary = packages.find((candidate) => candidate.slug === slug);
	if (!summary) error(404, 'Not found');
	const [data, records] = await Promise.all([
		readLocalizedPackage(summary, lang),
		readFeedRecords()
	]);
	return new Response(
		toRss(toChannel(summary, data, records[slug] ?? {}, lang, MESSAGES[lang])),
		{ headers: { 'content-type': 'application/rss+xml; charset=utf-8' } }
	);
};
