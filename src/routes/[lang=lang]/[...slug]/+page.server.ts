import { error } from '@sveltejs/kit';
import { LOCALES } from '#lib/i18n/locales.ts';
import { readLocalizedPackage } from '#lib/server/feed.ts';
import { iconRef } from '#lib/server/icons.ts';
import { readSiteIndex } from '#lib/server/site-index.ts';
import { nearbyPackages } from '#lib/view/nearby.ts';
import { packageLabel } from '#lib/view/package-label.ts';
import { previewVersions } from '#lib/view/preview.ts';
import { recentVulnerabilities } from '#lib/view/recent.ts';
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
	const iconOf = ({ icon }: typeof summary) =>
		icon && icons[icon] ? iconRef(icon, icons[icon]) : undefined;
	const data = await readLocalizedPackage(summary, params.lang);
	return {
		summary,
		label: packageLabel(summary, packages),
		icon: iconOf(summary),
		dataPath: `/data/${summary.ecosystem}/${summary.slug}.json`,
		// 전체 버전은 브라우저가 받지만, 표의 앞부분과 최근 취약점은 미리 만든 HTML에도 있어야 한다.
		preview: previewVersions(data),
		recent: recentVulnerabilities(data),
		nearby: nearbyPackages(summary, packages).map((other) => ({
			slug: other.slug,
			label: packageLabel(other, packages),
			icon: iconOf(other),
			latest: other.latest,
			latestCount: other.latestCount,
			latestSeverity: other.latestSeverity
		}))
	};
};
