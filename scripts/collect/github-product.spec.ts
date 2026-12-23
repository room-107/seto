import { describe, expect, it } from 'vitest';
import type { OsvVulnerability } from '#lib/judge/osv.ts';
import { releaseScheme } from '#lib/versions/release.ts';
import { namesReleases, productEntries } from './github-product.ts';

const engine = { vendor: 'Docker', product: 'Docker Engine', versions: [{ version: '0' }] };
const module = { vendor: 'Moby', product: 'Moby', versions: [{ version: 'v2.0.0-beta.25' }] };

describe('productEntries', () => {
	it('설정에 적은 제품 이름이 있으면 그 항목만 쓴다', () => {
		expect(productEntries([engine, module], ['Docker Engine'], 'moby/moby')).toEqual([engine]);
	});

	it('없으면 제조사와 제품이 저장소와 같은 항목을 쓴다', () => {
		expect(productEntries([module], ['Docker Engine'], 'moby/moby')).toEqual([module]);
		const kratos = { vendor: 'ory', product: 'kratos' };
		const same = { vendor: 'other', product: 'kratos' };
		expect(productEntries([kratos, same], [], 'ory/kratos')).toEqual([kratos]);
	});
});

describe('namesReleases', () => {
	const name = 'github.com/hashicorp/nomad';
	const record = (...events: { introduced?: string; fixed?: string }[]): OsvVulnerability => ({
		id: 'GHSA-aaaa-bbbb-cccc',
		affected: [{ package: { ecosystem: 'Go', name }, ranges: [{ type: 'SEMVER', events }] }]
	});
	const names = (...events: { introduced?: string; fixed?: string }[]) =>
		namesReleases(record(...events), name, releaseScheme);

	it('제품 버전으로 끝을 적은 기록만 대조한다', () => {
		expect(names({ introduced: '0' }, { fixed: '1.11.1' })).toBe(true);
		expect(names({ introduced: '0' })).toBe(false);
		expect(
			names({ introduced: '0' }, { fixed: '1.11.0-rc.1.0.20260511152149-cd7240c4099a' })
		).toBe(false);
	});

	it('다른 이름에 적은 범위는 보지 않는다', () => {
		expect(
			namesReleases(record({ introduced: '0' }, { fixed: '1.0.0' }), 'gitea.dev', releaseScheme)
		).toBe(false);
	});
});
