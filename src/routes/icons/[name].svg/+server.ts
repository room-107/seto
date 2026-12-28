import { error } from '@sveltejs/kit';
import { iconSvg } from '#lib/server/icons.ts';
import { readSiteIndex } from '#lib/server/site-index.ts';
import type { EntryGenerator, RequestHandler } from './$types';

export const prerender = true;

export const entries: EntryGenerator = async () => {
	const { icons } = await readSiteIndex();
	return Object.keys(icons).map((name) => ({ name }));
};

/** 로고 하나만 든 파일. 패키지 화면이 로고 몇 개를 그리려고 묶음 파일을 다 받지 않게 한다. */
export const GET: RequestHandler = async ({ params }) => {
	const { icons } = await readSiteIndex();
	const icon = icons[params.name];
	if (!icon) error(404, 'Not found');
	return new Response(iconSvg({ [params.name]: icon }), {
		headers: { 'content-type': 'image/svg+xml' }
	});
};
