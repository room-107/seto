import { describe, expect, it } from 'vitest';
import { paragraphs, parseSpringAdvisories } from './spring-advisories.ts';

const page = (slug: string, affected: string | null) => ({
	fields: { slug, severity: 'HIGH', publishedAt: 'December 17, 2026', project: 'Spring Boot', affected }
});

describe('parseSpringAdvisories', () => {
	it('CVE 공지만 읽고 날짜가 하루 밀리지 않는다', () => {
		const affected = JSON.stringify({ artifacts: ['g:a'], versions: [{ introduced: '4.0.0' }] });
		const nodes = [page('cve-2026-1234', affected), page('cve-2026-5678', null), page('policy', null)];
		expect(parseSpringAdvisories({ result: { data: { cves: { nodes } } } })).toEqual([
			{
				id: 'CVE-2026-1234',
				project: 'Spring Boot',
				severity: 'HIGH',
				published: '2026-12-17',
				artifacts: ['g:a'],
				versions: [{ introduced: '4.0.0' }]
			},
			expect.objectContaining({ id: 'CVE-2026-5678', artifacts: [], versions: [] })
		]);
	});
});

describe('paragraphs', () => {
	it('HTML을 문단과 목록으로 바꾼다', () => {
		expect(paragraphs('<p>Use <code>a &lt; b</code>.</p><ul><li>One</li></ul>')).toBe(
			'Use `a < b`.\n\n\n- One\n\n'
		);
	});
});
