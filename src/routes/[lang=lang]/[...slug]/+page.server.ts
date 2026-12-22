import { error } from '@sveltejs/kit';
import { LOCALES } from '#lib/i18n/locales.ts';
import { iconRef } from '#lib/server/icons.ts';
import { readSiteIndex } from '#lib/server/site-index.ts';
import type { EntryGenerator, PageServerLoad } from './$types';

// 주소는 /ko/next 처럼 언어와 패키지 이름뿐이다. 이름은 seto.config.ts에서 겹치지 않게 막는다.
export const entries: EntryGenerator = async () => {
	const { packages } = await readSiteIndex();
	return LOCALES.flatMap((lang) => packages.map(({ slug }) => ({ lang, slug })));
};

export const load: PageServerLoad = async ({ params }) => {
	const { packages, icons } = await readSiteIndex();
	const summary = packages.find((candidate) => candidate.slug === params.slug);
	if (!summary) error(404, 'Not found');
	return {
		summary,
		icon: summary.icon && icons[summary.icon] ? iconRef(summary.icon, icons[summary.icon]) : undefined,
		dataPath: `/data/${summary.ecosystem}/${summary.slug}.json`
	};
};
