import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findDuplicateSlugs, findFileLikeSlugs, slugOf, targets } from '../../seto.config.ts';
import { LOCALES } from './i18n/locales.ts';

describe('seto.config', () => {
	it('주소에 쓰는 이름이 대상끼리 겹치지 않는다', () => {
		expect(findDuplicateSlugs(targets)).toEqual([]);
	});

	it('주소 끝이 파일 확장자처럼 보이지 않는다', () => {
		expect(findFileLikeSlugs(targets)).toEqual([]);
		expect(
			findFileLikeSlugs([{ ecosystem: 'nuget', name: 'System.Text.Json', role: 'common' }])
		).toEqual(['System.Text.Json']);
	});

	it('제품이 아닌 화면의 주소를 쓰지 않는다', () => {
		expect(targets.map(slugOf).filter((slug) => slug === 'check')).toEqual([]);
	});

	it('겹치는 이름을 찾는다. 대소문자는 가리지 않는다', () => {
		expect(
			findDuplicateSlugs([
				{ ecosystem: 'npm', name: 'redis', role: 'backend' },
				{ ecosystem: 'db', name: 'Redis', role: 'database' }
			])
		).toEqual(['redis']);
	});

	// 종류 이름과 같은 주소(/ko/go)가 생기면 `/ko/go/*` 규칙이 그 페이지의 데이터 파일을 가로챈다.
	it('옛 주소 리다이렉트가 패키지 페이지와 그 데이터 파일, 피드를 가로채지 않는다', () => {
		const sources = readFileSync(new URL('../../static/_redirects', import.meta.url), 'utf8')
			.split('\n')
			.map((line) => line.trim())
			.filter((line) => line && !line.startsWith('#'))
			.map((line) => line.split(/\s+/)[0]);
		const caught = (path: string) =>
			sources.some((source) =>
				source.endsWith('/*') ? path.startsWith(source.slice(0, -1)) : source === path
			);
		const paths = LOCALES.flatMap((lang) =>
			targets.map(slugOf).flatMap((slug) => [
				`/${lang}/${slug}`,
				`/${lang}/${slug}/__data.json`,
				`/${lang}/${slug}/feed.xml`
			])
		);
		expect(paths.filter(caught)).toEqual([]);
	});

	// 묶여서 없어진 주소를 보내는 곳이 다시 없어지면 옛 링크가 404로 끝난다.
	it('주소 하나를 옮기는 리다이렉트는 지금 있는 패키지 페이지로 보낸다', () => {
		const pages = new Set(
			LOCALES.flatMap((lang) => targets.map((target) => `/${lang}/${slugOf(target)}`))
		);
		const destinations = readFileSync(new URL('../../static/_redirects', import.meta.url), 'utf8')
			.split('\n')
			.map((line) => line.trim().split(/\s+/))
			.filter(([source]) => source && !source.startsWith('#') && !source.endsWith('/*'))
			.map(([, destination]) => destination);
		expect(destinations.filter((destination) => !pages.has(destination))).toEqual([]);
	});
});

describe('GitHub 릴리스로 배포하는 제품', () => {
	it('새 버전의 취약점을 채울 제조사 자료를 같이 적는다', () => {
		const missing = targets.filter((target) => target.github && !target.vendor?.length);
		expect(missing.map(({ name }) => name)).toEqual([]);
	});
});
