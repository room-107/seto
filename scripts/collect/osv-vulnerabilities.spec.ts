import { describe, expect, it } from 'vitest';
import { pep440Scheme } from '#lib/versions/pep440.ts';
import { toVulnerabilities } from './osv-vulnerabilities.ts';

const context = {
	matches: (pkg: { name: string; ecosystem: string }) => pkg.name === 'fastapi',
	scheme: pep440Scheme,
	epss: new Map()
};
const affected = [
	{
		package: { ecosystem: 'PyPI', name: 'fastapi' },
		ranges: [{ type: 'ECOSYSTEM', events: [{ introduced: '0' }, { fixed: '0.109.1' }] }]
	}
];

describe('toVulnerabilities의 제목', () => {
	it('제목이 없는 기록은 요약의 첫 문장을 제목으로 쓴다 (PYSEC-2024-38)', () => {
		const [vulnerability] = toVulnerabilities(
			[
				{
					id: 'PYSEC-2024-38',
					aliases: ['CVE-2024-24762'],
					details:
						'FastAPI is a web framework for building APIs. When using form data, `python-multipart` uses a Regular Expression to parse the header.',
					affected
				}
			],
			context
		);
		expect(vulnerability.title).toBe('FastAPI is a web framework for building APIs.');
		// 화면은 요약이 제목으로 시작하면 제목을 따로 보여주지 않는다.
		expect(vulnerability.summary?.startsWith(vulnerability.title)).toBe(true);
	});

	it('묶음의 다른 기록에 제목이 있으면 그것을 쓴다', () => {
		const [vulnerability] = toVulnerabilities(
			[
				{ id: 'PYSEC-2021-100', aliases: ['GHSA-8h2j-cgx8-6xv7'], details: 'FastAPI versions lower than 0.65.2 are affected.', affected },
				{
					id: 'GHSA-8h2j-cgx8-6xv7',
					aliases: ['PYSEC-2021-100'],
					summary: 'Cross-Site Request Forgery (CSRF) in FastAPI',
					details: 'FastAPI versions lower than 0.65.2 are affected.',
					affected
				}
			],
			context
		);
		expect(vulnerability.title).toBe('Cross-Site Request Forgery (CSRF) in FastAPI');
	});
});

describe('toVulnerabilities의 번호', () => {
	it('자기 번호가 중복이라 취소된 기록은 합쳐진 번호로 적는다 (Next.js의 React2Shell)', () => {
		const score = { probability: 0.99, percentile: 0.99 };
		const [vulnerability] = toVulnerabilities(
			[{ id: 'GHSA-9qr9-h5gf-34mp', summary: 'Next.js is vulnerable to RCE', affected }],
			{ ...context, epss: new Map([['CVE-2025-55182', score]]) }
		);
		expect(vulnerability).toMatchObject({
			id: 'CVE-2025-55182',
			sourceId: 'GHSA-9qr9-h5gf-34mp',
			aliases: ['GHSA-9qr9-h5gf-34mp'],
			epss: score
		});
	});
});
