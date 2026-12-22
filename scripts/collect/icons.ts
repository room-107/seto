import * as simpleIcons from 'simple-icons';
import type { BrandIconData } from '#lib/data/types.ts';

type SimpleIcon = { hex: string; path: string };

/** 타일 색이 이보다 밝으면 글리프를 어둡게 한다. */
const LIGHT_TILE_LUMINANCE = 0.35;

function luminance(hex: string): number {
	const [r, g, b] = [0, 2, 4].map((start) => {
		const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
		return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** simple-icons(CC0-1.0)에서 로고를 찾는다. 없으면 undefined이고 화면은 SETO 로고를 쓴다. */
export function findIcon(slug: string): BrandIconData | undefined {
	const key = `si${slug[0].toUpperCase()}${slug.slice(1)}`;
	const icon = (simpleIcons as unknown as Record<string, SimpleIcon | undefined>)[key];
	if (!icon) return undefined;
	return {
		hex: icon.hex,
		path: icon.path,
		...(luminance(icon.hex) > LIGHT_TILE_LUMINANCE ? { darkGlyph: true } : {})
	};
}
