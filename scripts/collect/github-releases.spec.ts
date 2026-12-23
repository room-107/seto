import { describe, expect, it } from 'vitest';
import { releaseScheme } from '#lib/versions/release.ts';
import { mergeReleases } from './github-releases.ts';

describe('mergeReleases', () => {
	it('저장소에만 있는 옛 버전을 더하고, 같은 버전은 제조사의 릴리스를 쓴다', () => {
		expect(
			mergeReleases(
				[
					{ version: 'v29.10.2', released: '2026-12-10' },
					{ version: 'v28.5.2', released: '2025-11-05' }
				],
				[
					{ version: 'v28.5.2+incompatible', released: '2025-11-04' },
					{ version: 'v1.7.0+incompatible', released: '2015-06-16' }
				],
				releaseScheme
			)
		).toEqual([
			{ version: 'v29.10.2', released: '2026-12-10' },
			{ version: 'v28.5.2', released: '2025-11-05' },
			{ version: 'v1.7.0', released: '2015-06-16' }
		]);
	});

	it('같은 저장소에 올린 다른 제품의 태그는 넣지 않는다', () => {
		const tags = ['helm-chart-3.0.0', 'ent-changelog-1.11.12', 'client/v0.6.4', 'v3.0.0'];
		const official = tags.map((version) => ({ version, released: '2026-12-18' }));
		expect(mergeReleases(official, [], releaseScheme).map(({ version }) => version)).toEqual([
			'v3.0.0'
		]);
	});

	it('배포자가 거둬들였다는 표시를 옮긴다', () => {
		expect(
			mergeReleases(
				[{ version: 'v1.2.0', released: '2026-01-02' }],
				[{ version: 'v1.2.0', released: '2026-01-01', withdrawn: true }],
				releaseScheme
			)
		).toEqual([{ version: 'v1.2.0', released: '2026-01-02', withdrawn: true }]);
	});
});
