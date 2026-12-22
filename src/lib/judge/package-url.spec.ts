import { describe, expect, it } from 'vitest';
import { mentionMatcher, parsePackageUrl, refersToPackage } from './package-url.ts';

describe('parsePackageUrl', () => {
	it('종류와 이름을 읽고 버전과 조건은 버린다', () => {
		expect(parsePackageUrl('pkg:npm/axios')).toEqual({ type: 'npm', name: 'axios' });
		expect(parsePackageUrl('pkg:npm/axios@1.20.0?arch=x64#lib')).toEqual({
			type: 'npm',
			name: 'axios'
		});
		expect(parsePackageUrl('pkg:PyPI/Django@5.0')).toEqual({ type: 'pypi', name: 'Django' });
	});

	it('npm의 범위 이름은 인코딩돼 있든 아니든 같게 읽는다', () => {
		expect(parsePackageUrl('pkg:npm/%40angular/core@19.0.0')).toEqual({
			type: 'npm',
			name: '@angular/core'
		});
		expect(parsePackageUrl('pkg:npm/@angular/core')).toEqual({ type: 'npm', name: '@angular/core' });
	});

	it('패키지 주소가 아니면 읽지 않는다', () => {
		expect(parsePackageUrl('https://github.com/axios/axios')).toBeUndefined();
		expect(parsePackageUrl('pkg:npm/')).toBeUndefined();
	});
});

describe('refersToPackage', () => {
	it('패키지 주소의 종류와 이름이 모두 맞아야 한다', () => {
		expect(refersToPackage({ packageURL: 'pkg:npm/axios' }, 'npm', 'axios')).toBe(true);
		expect(refersToPackage({ packageURL: 'pkg:pypi/axios' }, 'npm', 'axios')).toBe(false);
		expect(refersToPackage({ packageURL: 'pkg:npm/axios-retry' }, 'npm', 'axios')).toBe(false);
		expect(refersToPackage({ packageURL: 'pkg:github/axios/axios' }, 'npm', 'axios')).toBe(false);
	});

	it('종류마다 같은 패키지로 치는 표기를 맞춘다', () => {
		expect(refersToPackage({ packageURL: 'pkg:pypi/Typing_Extensions' }, 'pypi', 'typing-extensions')).toBe(true);
		expect(
			refersToPackage(
				{ packageURL: 'pkg:maven/org.springframework/spring-webmvc@6.2.0' },
				'maven',
				'org.springframework:spring-webmvc'
			)
		).toBe(true);
		expect(refersToPackage({ packageURL: 'pkg:composer/dompdf/dompdf' }, 'packagist', 'dompdf/dompdf')).toBe(true);
		expect(
			refersToPackage({ packageURL: 'pkg:golang/github.com/gin-gonic/gin' }, 'go', 'github.com/gin-gonic/gin')
		).toBe(true);
		expect(refersToPackage({ packageURL: 'pkg:nuget/Log4Net' }, 'nuget', 'log4net')).toBe(true);
	});

	it('패키지 주소가 없으면 저장소 주소와 패키지 이름으로 본다', () => {
		expect(
			refersToPackage({ collectionURL: 'https://pypi.org', packageName: 'tornado' }, 'pypi', 'tornado')
		).toBe(true);
		expect(
			refersToPackage(
				{ collectionURL: 'https://www.npmjs.com/', packageName: 'undici' },
				'npm',
				'undici'
			)
		).toBe(true);
		expect(
			refersToPackage(
				{ collectionURL: 'https://repo1.maven.org/maven2/', packageName: 'org.apache.logging.log4j:log4j-core' },
				'maven',
				'org.apache.logging.log4j:log4j-core'
			)
		).toBe(true);
		// 다른 저장소의 같은 이름은 다른 패키지다.
		expect(
			refersToPackage({ collectionURL: 'https://wordpress.org/plugins', packageName: 'express' }, 'npm', 'express')
		).toBe(false);
	});

	it('제품 이름만 있으면 받지 않는다', () => {
		expect(refersToPackage({}, 'npm', 'express')).toBe(false);
		expect(refersToPackage({ packageName: 'express' }, 'npm', 'express')).toBe(false);
	});

	it('패키지 주소가 다른 패키지를 가리키면 저장소 주소가 맞아도 받지 않는다', () => {
		expect(
			refersToPackage(
				{ packageURL: 'pkg:npm/other', collectionURL: 'https://registry.npmjs.org', packageName: 'axios' },
				'npm',
				'axios'
			)
		).toBe(false);
	});
});

describe('mentionMatcher', () => {
	it('주소에 패키지 이름이 낱말로 들어 있을 때만 맞는다', () => {
		const next = mentionMatcher('npm', 'next');
		expect(next('https://github.com/vercel/next.js/security/advisories/GHSA-xxxx')).toBe(true);
		expect(next('https://github.com/nextcloud/server/pull/1')).toBe(false);
		expect(next('https://example.com/annex/next')).toBe(true);
	});

	it('범위가 있는 npm 이름은 범위 이름으로 찾는다', () => {
		const core = mentionMatcher('npm', '@angular/core');
		expect(core('https://github.com/angular/angular/commit/abc')).toBe(true);
		expect(core('https://github.com/vuejs/core/commit/abc')).toBe(false);
	});

	it('Maven은 artifact 이름, Go는 모듈 경로로 찾는다', () => {
		expect(mentionMatcher('maven', 'org.apache.logging.log4j:log4j-core')('https://x.test/log4j-core/1')).toBe(true);
		expect(
			mentionMatcher('go', 'github.com/gin-gonic/gin')('https://github.com/gin-gonic/gin/pull/1')
		).toBe(true);
	});
});
