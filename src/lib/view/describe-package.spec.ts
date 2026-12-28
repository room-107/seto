import { describe, expect, it } from 'vitest';
import type { PackageSummary } from '#lib/data/types.ts';
import { en } from '#lib/i18n/messages/en.ts';
import { ja } from '#lib/i18n/messages/ja.ts';
import { ko } from '#lib/i18n/messages/ko.ts';
import { describePackage } from './describe-package.ts';

const summary = (more: Partial<PackageSummary> = {}): PackageSummary => ({
	ecosystem: 'npm',
	slug: 'kit',
	name: 'kit',
	role: 'common',
	latest: '2.0.0',
	latestReleased: '2026-01-01',
	latestSeverity: 'none',
	latestCount: 0,
	total: 3,
	stableCount: 1,
	prereleaseCount: 0,
	recent: { id: 'CVE-1', published: '2026-01-02' },
	ids: [],
	related: { count: 0, vulnerabilities: 0 },
	registryUrl: 'https://example.com',
	...more
});

describe('describePackage', () => {
	it('최신 버전에 취약점이 없으면 없다고 적고 등록 건수와 최근 번호를 담는다', () => {
		expect(describePackage(summary(), ko)).toBe(
			'kit 2.0.0(최신 정식 버전): 알려진 취약점 없음. 등록된 취약점 3건의 버전별 심각도, CVSS, EPSS와 권장 버전. 최근 공개: CVE-1(2026-01-02).'
		);
	});

	it('최신 버전에 취약점이 있으면 최고 심각도와 건수를 적는다', () => {
		const affected = summary({ latestCount: 2, latestSeverity: 'high' });
		expect(describePackage(affected, ko)).toContain('(최신 정식 버전): High 포함 2건.');
		expect(describePackage(affected, en)).toContain('(latest stable): 2 including High.');
		expect(describePackage(affected, ja)).toContain('(最新安定版): High を含む2件。');
	});

	it('등록된 취약점이 없으면 건수와 최근 번호를 적지 않는다', () => {
		const empty = summary({ total: 0, recent: undefined });
		expect(describePackage(empty, ko)).toBe(
			'kit 2.0.0(최신 정식 버전): 알려진 취약점 없음. 등록된 취약점은 없습니다.'
		);
		expect(describePackage(empty, en)).toBe(
			'kit 2.0.0 (latest stable): No known vulnerabilities. No vulnerabilities on record.'
		);
		expect(describePackage(empty, ja)).toBe(
			'kit 2.0.0(最新安定版): 既知の脆弱性なし。登録済みの脆弱性はありません。'
		);
	});

	it('관련 패키지가 있으면 건수가 기본 구성의 것이라고 밝힌다', () => {
		const scoped = summary({ related: { count: 2, vulnerabilities: 4 } });
		expect(describePackage(scoped, ko)).toContain('기본 구성의 알려진 취약점 없음. 기본 구성에 등록된');
		expect(describePackage(scoped, en)).toContain('(latest stable, base setup)');
		expect(describePackage(scoped, en)).toContain('on record for the base setup.');
		expect(describePackage(scoped, ja)).toContain('(最新安定版、基本構成)');
		expect(describePackage(scoped, ja)).toContain('基本構成に登録済み');
	});

	it('여러 패키지를 묶은 제품도 화면처럼 기본 구성이라고 밝힌다', () => {
		expect(describePackage(summary({ packages: ['a', 'b'] }), ko)).toContain('기본 구성에 등록된');
		expect(describePackage(summary({ packages: ['a'] }), ko)).not.toContain('기본 구성');
	});

	it('영어는 1건이면 단수로 쓴다', () => {
		expect(describePackage(summary({ total: 1 }), en)).toContain('for 1 vulnerability on record.');
	});
});
