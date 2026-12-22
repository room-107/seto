import type { IdIndex } from '#lib/data/types.ts';
import { readSiteIndex } from '#lib/server/site-index.ts';

export const prerender = true;

/** 메인에서 취약점 번호로 찾을 때 받는 목록. 패키지 주소 이름마다 [표시 번호, 다른 번호...]. */
export async function GET(): Promise<Response> {
	const { packages } = await readSiteIndex();
	const index: IdIndex = Object.fromEntries(packages.map(({ slug, ids }) => [slug, ids]));
	return new Response(JSON.stringify(index), {
		headers: { 'content-type': 'application/json' }
	});
}
