import { FALLBACK_LOCALE, LOCALES } from '#lib/i18n/locales.ts';
import { readSiteIndex } from '#lib/server/site-index.ts';
import { SITE_ORIGIN } from '#lib/site.ts';

export const prerender = true;

const escape = (text: string) =>
	text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** 언어마다 한 줄씩 적고, 같은 화면의 다른 언어 주소를 함께 알린다. */
function entry(path: string): string {
	const url = (lang: string) => escape(`${SITE_ORIGIN}/${lang}${path}`);
	const alternates = [
		...LOCALES.map((lang) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${url(lang)}"/>`),
		`<xhtml:link rel="alternate" hreflang="x-default" href="${url(FALLBACK_LOCALE)}"/>`
	].join('');
	return LOCALES.map((lang) => `<url><loc>${url(lang)}</loc>${alternates}</url>`).join('\n');
}

export async function GET(): Promise<Response> {
	const { packages } = await readSiteIndex();
	const paths = ['', '/check', ...packages.map(({ slug }) => `/${slug}`)];
	const body = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
		...paths.map(entry),
		'</urlset>'
	].join('\n');
	return new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
}
