import { describe, expect, it } from 'vitest';
import { classifyReference, pickReferences } from '../../../scripts/collect/references.ts';

describe('classifyReference', () => {
	it('커밋과 풀 리퀘스트는 패치다', () => {
		expect(classifyReference('https://github.com/vercel/next.js/commit/52a078da3884', 'WEB')).toBe(
			'fix'
		);
		expect(classifyReference('https://github.com/django/django/pull/123', 'WEB')).toBe('fix');
	});

	it('릴리스 태그는 릴리스 노트다', () => {
		expect(classifyReference('https://github.com/vercel/next.js/releases/tag/v12.3.5', 'WEB')).toBe(
			'release'
		);
	});

	it('주소로 모르면 출처가 적은 종류를 쓴다', () => {
		expect(classifyReference('https://example.com/post', 'ARTICLE')).toBe('article');
		expect(classifyReference('https://example.com/post', 'WEB')).toBe('other');
	});
});

describe('pickReferences', () => {
	it('원문 링크, 패키지 주소, 겹치는 링크를 빼고 패치부터 놓는다', () => {
		const picked = pickReferences([
			{ url: 'https://nvd.nist.gov/vuln/detail/CVE-2025-29927', type: 'ADVISORY' },
			{ url: 'https://github.com/vercel/next.js', type: 'PACKAGE' },
			{ url: 'https://www.openwall.com/lists/oss-security/2025/03/23/3', type: 'WEB' },
			{ url: 'https://github.com/vercel/next.js/releases/tag/v12.3.5', type: 'WEB' },
			{ url: 'https://github.com/vercel/next.js/commit/52a078da3884', type: 'WEB' },
			{ url: 'https://github.com/vercel/next.js/commit/52a078da3884/', type: 'FIX' }
		]);
		expect(picked).toEqual([
			{ kind: 'fix', url: 'https://github.com/vercel/next.js/commit/52a078da3884' },
			{ kind: 'release', url: 'https://github.com/vercel/next.js/releases/tag/v12.3.5' },
			{ kind: 'other', url: 'https://www.openwall.com/lists/oss-security/2025/03/23/3' }
		]);
	});

	it('남는 것이 없으면 비운다', () => {
		expect(pickReferences([{ url: 'https://osv.dev/vulnerability/GHSA-x', type: 'WEB' }])).toBe(
			undefined
		);
	});
});
