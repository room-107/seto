import { readSiteIndex } from '#lib/server/site-index.ts';
import type { LayoutServerLoad } from './$types';

/** 바닥글에 적는 마지막 수집 시각. 모든 화면이 같이 쓴다. */
export const load: LayoutServerLoad = async () => ({
	updatedAt: (await readSiteIndex()).updatedAt
});
