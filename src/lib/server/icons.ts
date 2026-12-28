import type { BrandIconData, BrandIconRef } from '#lib/data/types.ts';

/*
 * 로고 경로는 SVG 파일에만 두고, 페이지에는 위치만 넘긴다.
 * 로고를 다 그리는 목록은 묶음 파일(/icons.svg)을, 몇 개만 그리는 패키지 화면은 로고마다 따로 둔 파일을 받는다.
 */

/** 로고를 symbol로 담은 SVG. 페이지는 `<use href="파일#이름">`으로 가져다 쓴다. */
export function iconSvg(icons: Record<string, BrandIconData>): string {
	const symbols = Object.entries(icons).map(
		([slug, { path }]) => `<symbol id="${slug}" viewBox="0 0 24 24"><path d="${path}"/></symbol>`
	);
	return `<svg xmlns="http://www.w3.org/2000/svg">${symbols.join('')}</svg>`;
}

function refIn(file: string, slug: string, { hex, darkGlyph }: BrandIconData): BrandIconRef {
	return { hex, ...(darkGlyph ? { darkGlyph: true } : {}), href: `${file}#${slug}` };
}

/** 로고 하나만 든 파일 안의 위치. */
export function iconRef(slug: string, icon: BrandIconData): BrandIconRef {
	return refIn(`/icons/${slug}.svg`, slug, icon);
}

/** 묶음 파일 안의 위치. */
export function iconRefs(icons: Record<string, BrandIconData>): Record<string, BrandIconRef> {
	return Object.fromEntries(
		Object.entries(icons).map(([slug, icon]) => [slug, refIn('/icons.svg', slug, icon)])
	);
}
