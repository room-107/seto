import { describe, expect, it } from 'vitest';
import { dottedScheme } from '#lib/versions/dotted.ts';
import { isRubyAffected, meetsRequirement, parseAdvisory } from './ruby-advisories.ts';

const scheme = dottedScheme();

const YAML = `---
engine: ruby
cve: 2023-28755
ghsa: hv5j-3h9f-99c2
url: https://www.ruby-lang.org/en/news/2023/03/28/redos-in-uri-cve-2023-28755/
title: ReDoS vulnerability in URI
date: 2023-03-28
description: |
  A ReDoS issue was discovered in the URI component.

  The URI parser mishandles invalid URLs.
cvss_v3: 5.3
patched_versions:
  - "~> 2.7.8"
  - "~> 3.0.6"
  - ">= 3.2.2"
`;

describe('parseAdvisory', () => {
	it('번호, 제목, 설명, 고친 버전을 읽는다', () => {
		expect(parseAdvisory(YAML)).toEqual({
			id: 'CVE-2023-28755',
			aliases: ['GHSA-hv5j-3h9f-99c2'],
			title: 'ReDoS vulnerability in URI',
			description:
				'A ReDoS issue was discovered in the URI component.\n\nThe URI parser mishandles invalid URLs.',
			date: '2023-03-28',
			url: 'https://www.ruby-lang.org/en/news/2023/03/28/redos-in-uri-cve-2023-28755/',
			cvss: 5.3,
			patched: ['~> 2.7.8', '~> 3.0.6', '>= 3.2.2'],
			unaffected: []
		});
	});

	it('CVE가 없으면 GHSA 번호를 쓴다', () => {
		expect(parseAdvisory('ghsa: 7x2q-68qv-6p8x\ntitle: Double free\ndate: 2026-11-18\n')?.id).toBe(
			'GHSA-7x2q-68qv-6p8x'
		);
	});

	it('번호나 제목이 없으면 읽지 않는다', () => {
		expect(parseAdvisory('title: only title\n')).toBeUndefined();
	});
});

describe('meetsRequirement', () => {
	it('~>는 마지막 자리만 올라간다', () => {
		expect(meetsRequirement('3.0.6', '~> 3.0.6', scheme)).toBe(true);
		expect(meetsRequirement('3.0.9', '~> 3.0.6', scheme)).toBe(true);
		expect(meetsRequirement('3.1.0', '~> 3.0.6', scheme)).toBe(false);
		expect(meetsRequirement('3.0.5', '~> 3.0.6', scheme)).toBe(false);
	});

	it('쉼표로 이은 조건은 모두 맞아야 한다', () => {
		expect(meetsRequirement('2.6.5', '>= 2.6.0, < 2.6.7', scheme)).toBe(true);
		expect(meetsRequirement('2.6.7', '>= 2.6.0, < 2.6.7', scheme)).toBe(false);
	});

	it('시험판보다 높다는 조건은 그 정식 버전부터 맞는다', () => {
		expect(meetsRequirement('2.6.0', '> 2.6.0-preview1', scheme)).toBe(true);
		expect(meetsRequirement('4.0.10', '> 2.6.0-preview1', scheme)).toBe(true);
		expect(meetsRequirement('2.5.9', '> 2.6.0-preview1', scheme)).toBe(false);
	});
});

describe('isRubyAffected', () => {
	const advisory = parseAdvisory(YAML)!;

	it('고친 버전에 들지 않으면 영향받는다', () => {
		expect(isRubyAffected('3.1.3', advisory, scheme)).toBe(true);
		expect(isRubyAffected('3.0.5', advisory, scheme)).toBe(true);
	});

	it('고친 버전이면 영향받지 않는다', () => {
		expect(isRubyAffected('3.0.6', advisory, scheme)).toBe(false);
		expect(isRubyAffected('3.4.0', advisory, scheme)).toBe(false);
	});
});
