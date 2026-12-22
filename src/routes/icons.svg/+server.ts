import { readSiteIndex } from '#lib/server/site-index.ts';

export const prerender = true;

/** 모든 패키지 로고를 symbol로 모은 파일. 페이지는 <use href="/icons.svg#slug">로 가져다 쓴다. */
export async function GET(): Promise<Response> {
	const { icons } = await readSiteIndex();
	const symbols = Object.entries(icons)
		.map(([slug, icon]) => `<symbol id="${slug}" viewBox="0 0 24 24"><path d="${icon.path}"/></symbol>`)
		.join('');
	return new Response(`<svg xmlns="http://www.w3.org/2000/svg">${symbols}</svg>`, {
		headers: { 'content-type': 'image/svg+xml' }
	});
}
