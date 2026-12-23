import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { SiteIndex } from '#lib/data/types.ts';
import { identify } from '#lib/stack/catalog.ts';
import { byName } from '#lib/view/packages.ts';
import { slugOf, targets } from '../../../seto.config.ts';
import {
	derivedImages,
	images,
	packageAliases,
	packagePrefixes,
	toolNames
} from '../../../stack.config.ts';
import { readLockstep } from './site-index.ts';
import { buildCatalog } from './stack-catalog.ts';

const { packages } = JSON.parse(readFileSync('static/data/index.json', 'utf8')) as SiteIndex;
const catalog = buildCatalog(targets, packages, {}, await readLockstep(packages));

describe('stack.config', () => {
	const slugs = new Set(targets.map(slugOf));

	it('있는 대상으로만 잇는다', () => {
		const pointed = [
			...Object.values(packageAliases).flatMap(Object.values),
			...Object.values(packagePrefixes).flatMap(Object.values),
			...Object.values(toolNames),
			...Object.values(images),
			...Object.values(derivedImages)
		];
		expect(pointed.filter((slug) => !slugs.has(slug))).toEqual([]);
	});

	it('다른 이름은 같은 종류의 대상으로만 잇는다', () => {
		const ecosystems = new Map(targets.map((target) => [slugOf(target), target.ecosystem]));
		for (const [ecosystem, names] of Object.entries(packageAliases)) {
			for (const [name, slug] of Object.entries(names)) {
				// 톰캣과 Kafka는 데이터베이스·서버로 싣는다. Maven 묶음과 번호가 같다.
				const expected = slug === 'tomcat' || slug === 'kafka' ? 'db' : ecosystem;
				expect([name, ecosystems.get(slug)]).toEqual([name, expected]);
			}
		}
	});

	it('같은 이미지를 두 가지로 읽지 않는다', () => {
		expect(Object.keys(derivedImages).filter((name) => name in images)).toEqual([]);
	});
});

it('스택 추가의 목록은 알파벳순이다', () => {
	expect(catalog.products.map(({ slug }) => slug)).toEqual(
		packages.toSorted(byName).map(({ slug }) => slug)
	);
});

describe('identify', () => {
	it.each([
		['npm', 'next', 'next', 'same'],
		['npm', 'react-dom', 'react', 'same'],
		['maven', 'org.springframework.boot:spring-boot-starter-web', 'spring-boot', 'same'],
		['maven', 'org.apache.logging.log4j:log4j-core', 'log4j', 'same'],
		['pypi', 'Django', 'django', 'same'],
		['pypi', 'psycopg2_binary', 'psycopg2', 'same'],
		['nuget', 'newtonsoft.json', 'newtonsoft-json', 'same'],
		['docker', 'postgres', 'postgresql', 'same'],
		['docker', 'bitnami/redis', 'redis', 'same'],
		['docker', 'postgis/postgis', 'postgresql', 'derived'],
		['runtime', 'nodejs', 'nodejs', 'same'],
		// log4j-api만 쓰는 곳에는 log4j-core가 없다.
		['maven', 'org.apache.logging.log4j:log4j-api', 'log4j', 'member']
	] as const)('%s의 %s는 %s(%s)', (source, name, slug, relation) => {
		expect(identify(catalog, source, name)).toEqual({ slug, relation });
	});

	it.each([
		['npm', 'nextt'],
		// 번호를 따로 매기는 관련 패키지. 본체의 버전으로는 판정할 수 없다.
		['npm', '@sveltejs/adapter-static'],
		['npm', 'lodash.template'],
		['npm', 'constructor'],
		['npm', '__proto__'],
		// 이름만 같은 다른 저장소의 것.
		['npm', 'django'],
		['docker', 'someone/postgres'],
		['docker', 'registry.example.com/postgres'],
		['maven', 'com.example:spring-boot']
	] as const)('%s의 %s는 잇지 않는다', (source, name) => {
		expect(identify(catalog, source, name)).toBeUndefined();
	});

	it('Go는 메이저가 붙은 경로도 같은 제품이다', () => {
		const target = targets.find(
			({ ecosystem, name }) => ecosystem === 'go' && /^github\.com\/[^/]+\/[^/]+$/.test(name)
		);
		const slug = target && slugOf(target);
		expect(identify(catalog, 'go', `${target?.name}/v9`)).toEqual({ slug, relation: 'same' });
	});

	it('공개하지 않는 대상은 어느 이름으로도 이어지지 않는다', () => {
		const published = new Set(packages.map(({ slug }) => slug));
		const pointed = [catalog.names, catalog.prefixes, catalog.members]
			.flatMap((table) => Object.values(table))
			.flatMap((names) => Object.values(names));
		expect(
			[...pointed, ...Object.values(catalog.derived)].filter((slug) => !published.has(slug))
		).toEqual([]);
		expect(published.size).toBeLessThan(targets.length);
	});
});
