import { describe, expect, it } from 'vitest';
import { iconRef, iconRefs, iconSvg } from './icons.ts';

const icons = {
	bun: { hex: '000000', path: 'M0 0h1' },
	npm: { hex: 'ffffff', path: 'M1 1h2', darkGlyph: true }
};

describe('로고 파일', () => {
	it('로고마다 이름이 붙은 symbol을 담는다', () => {
		expect(iconSvg(icons)).toBe(
			'<svg xmlns="http://www.w3.org/2000/svg">' +
				'<symbol id="bun" viewBox="0 0 24 24"><path d="M0 0h1"/></symbol>' +
				'<symbol id="npm" viewBox="0 0 24 24"><path d="M1 1h2"/></symbol></svg>'
		);
	});

	it('페이지에는 경로 대신 위치만 넘긴다', () => {
		expect(iconRef('bun', icons.bun)).toEqual({ hex: '000000', href: '/icons/bun.svg#bun' });
		expect(iconRefs(icons).npm).toEqual({
			hex: 'ffffff',
			darkGlyph: true,
			href: '/icons.svg#npm'
		});
	});
});
