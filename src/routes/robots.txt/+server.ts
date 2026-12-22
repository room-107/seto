import { SITE_ORIGIN } from '#lib/site.ts';

export const prerender = true;

export function GET(): Response {
	return new Response(`User-agent: *\nDisallow:\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`, {
		headers: { 'content-type': 'text/plain; charset=utf-8' }
	});
}
