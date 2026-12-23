import { describe, expect, it } from 'vitest';
import { repeatsSummary } from './title.ts';

describe('repeatsSummary', () => {
	it('요약이 제목으로 시작하면 되풀이다', () => {
		expect(
			repeatsSummary(
				'PHP before 5.2.3 allows context-dependent attackers to cause a denial of service.',
				'PHP before 5.2.3 allows context-dependent attackers to cause a denial of service. More text.'
			)
		).toBe(true);
	});

	it('한쪽에만 강조 표시가 있어도 같은 글로 본다', () => {
		// PostgreSQL CVE-2015-0242: 제목에는 *printf, 요약에는 printf
		expect(
			repeatsSummary(
				'Stack-based buffer overflow in the *printf function implementations in PostgreSQL before 9.0.19',
				'Stack-based buffer overflow in the printf function implementations in PostgreSQL before 9.0.19, 9.1.x before 9.1.15'
			)
		).toBe(true);
		// FastAPI CVE-2024-24762: 제목에만 백틱
		expect(
			repeatsSummary(
				'When using form data, `python-multipart` uses a Regular Expression',
				'When using form data, python-multipart uses a Regular Expression to parse the header.'
			)
		).toBe(true);
	});

	it('제목이 따로 있으면 되풀이가 아니다', () => {
		expect(
			repeatsSummary('Cross-Site Request Forgery (CSRF) in FastAPI', 'FastAPI versions lower than 0.65.2 are affected.')
		).toBe(false);
		expect(repeatsSummary('제목', undefined)).toBe(false);
	});
});
