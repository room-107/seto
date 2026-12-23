import { describe, expect, it } from 'vitest';
import { releaseScheme } from './release.ts';

describe('releaseScheme', () => {
	it('취약점만 고친 릴리스를 원래 버전과 다음 버전 사이에 둔다', () => {
		const sorted = ['v11.0.7', 'v11.0.6+security-02', 'v11.0.6', 'v11.0.6+security-01']
			.map((version) => releaseScheme.normalize(version) as string)
			.sort(releaseScheme.compare);
		expect(sorted).toEqual(['11.0.6', '11.0.6+security-01', '11.0.6+security-02', '11.0.7']);
	});

	it('시험판과 계열은 시맨틱 버전과 같다', () => {
		expect(releaseScheme.normalize('v1.0')).toBe('1.0.0');
		expect(releaseScheme.isPrerelease('9.4.0-beta1')).toBe(true);
		expect(releaseScheme.isPrerelease('11.0.6+security-01')).toBe(false);
		expect(releaseScheme.line('13.4.1')).toBe('13');
	});
});
