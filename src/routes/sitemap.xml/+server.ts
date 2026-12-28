import { FALLBACK_LOCALE, LOCALES } from '#lib/i18n/locales.ts';
import { readSiteIndex } from '#lib/server/site-index.ts';
import { SITE_ORIGIN } from '#lib/site.ts';

export const prerender = true;

const escape = (text: string) =>
	text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** 언어마다 한 줄씩 적고, 같은 화면의 다른 언어 주소를 함께 알린다. */
function entry([path, lastmod]: [path: string, lastmod?: string]): string {
	const url = (lang: string) => escape(`${SITE_ORIGIN}/${lang}${path}`);
	const alternates = [
		...LOCALES.map((lang) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${url(lang)}"/>`),
		`<xhtml:link rel="alternate" hreflang="x-default" href="${url(FALLBACK_LOCALE)}"/>`
	].join('');
	const modified = lastmod ? `<lastmod>${lastmod}</lastmod>` : '';
	return LOCALES.map((lang) => `<url><loc>${url(lang)}</loc>${modified}${alternates}</url>`).join(
		'\n'
	);
}

export async function GET(): Promise<Response> {
	const { packages, updatedAt } = await readSiteIndex();
	// 날짜는 내용이 바뀐 날이다. 매일 수집했다고 모든 화면이 바뀐 것은 아니다.
	const paths: Parameters<typeof entry>[0][] = [
		['', updatedAt?.slice(0, 10)],
		['/check'],
		...packages.map(({ slug, latestReleased, recent }): [string, string] => [
			`/${slug}`,
			[latestReleased, recent?.published ?? ''].sort()[1]
		])
	];
	const body = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
		...paths.map(entry),
		'</urlset>'
	].join('\n');
	return new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
}
