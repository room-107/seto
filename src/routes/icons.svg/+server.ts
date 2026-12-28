import { iconSvg } from '#lib/server/icons.ts';
import { readSiteIndex } from '#lib/server/site-index.ts';

export const prerender = true;

/** 모든 패키지 로고를 모은 파일. 메인 목록과 내 스택 점검이 쓴다. */
export async function GET(): Promise<Response> {
	const { icons } = await readSiteIndex();
	return new Response(iconSvg(icons), { headers: { 'content-type': 'image/svg+xml' } });
}
