import { describe, expect, it } from 'vitest';
import { pinFamily } from './family.ts';

const same = (version: string) => version;

describe('pinFamily', () => {
	it('같은 번호로 나온 패키지를 그 줄에 묶는다', () => {
		const releases = [{ version: '6.1.0' }, { version: '4.3.0' }];
		const members = [
			{ name: 'spring-webmvc', versions: ['6.1.0', '4.3.0'] },
			// spring-webflux는 5.0부터 있어 4.3.0 줄에는 묶이지 않는다.
			{ name: 'spring-webflux', versions: ['6.1.0', '5.0.0'] }
		];
		expect(pinFamily(releases, members, same)).toEqual([
			{ version: '6.1.0', pinned: { 'spring-webmvc': '6.1.0', 'spring-webflux': '6.1.0' } },
			{ version: '4.3.0', pinned: { 'spring-webmvc': '4.3.0' } }
		]);
	});

	it('그 번호로 나온 패키지가 없는 줄은 그대로 둔다', () => {
		// jackson-databind 2.9.10.8은 databind만 따로 낸 버전이다.
		const releases = [{ version: '2.9.10.8' }];
		const result = pinFamily(releases, [{ name: 'jackson-core', versions: ['2.9.10'] }], same);
		expect(result).toEqual([{ version: '2.9.10.8' }]);
	});

	it('표기가 달라도 같은 번호면 그 패키지의 표기로 묶는다', () => {
		const normalize = (version: string) => version.replace(/\.RELEASE$/, '');
		const result = pinFamily(
			[{ version: '5.3.0' }],
			[{ name: 'spring-web', versions: ['5.3.0.RELEASE'] }],
			normalize
		);
		expect(result).toEqual([{ version: '5.3.0', pinned: { 'spring-web': '5.3.0.RELEASE' } }]);
	});

	it('본체가 직접 정한 버전은 남긴다', () => {
		const result = pinFamily(
			[{ version: '1.26.0', pinned: { toolchain: '1.26.0' } }],
			[{ name: 'other', versions: ['1.26.0'] }],
			same
		);
		expect(result[0].pinned).toEqual({ toolchain: '1.26.0', other: '1.26.0' });
	});
});
