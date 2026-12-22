import type { BrandIconData, BrandIconRef } from '#lib/data/types.ts';

/** 로고 경로는 묶음 파일(/icons.svg)에 한 번만 두고, 페이지에는 위치만 넘긴다. */
export const ICON_SPRITE_PATH = '/icons.svg';

export function iconRef(slug: string, icon: BrandIconData): BrandIconRef {
	return {
		hex: icon.hex,
		...(icon.darkGlyph ? { darkGlyph: true } : {}),
		href: `${ICON_SPRITE_PATH}#${slug}`
	};
}

export function iconRefs(icons: Record<string, BrandIconData>): Record<string, BrandIconRef> {
	return Object.fromEntries(Object.entries(icons).map(([slug, icon]) => [slug, iconRef(slug, icon)]));
}
