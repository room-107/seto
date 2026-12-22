import { LOCALES } from '#lib/i18n/locales.ts';
import { iconRefs } from '#lib/server/icons.ts';
import { readSiteIndex } from '#lib/server/site-index.ts';
import type { EntryGenerator, PageServerLoad } from './$types';

export const entries: EntryGenerator = () => LOCALES.map((lang) => ({ lang }));

/**
 * 취약점 번호는 수가 많아 페이지에 넣지 않는다. 번호로 찾을 때 /ids.json을 따로 받는다.
 * 로고도 경로 대신 묶음 파일(/icons.svg) 안의 위치만 넘긴다.
 */
export const load: PageServerLoad = async () => {
	const { packages, icons } = await readSiteIndex();
	return { packages: packages.map(({ ids: _ids, ...rest }) => rest), icons: iconRefs(icons) };
};
