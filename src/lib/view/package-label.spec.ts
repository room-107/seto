import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { SiteIndex } from '#lib/data/types.ts';
import { packageLabel } from './package-label.ts';

const database = { ecosystem: 'db', slug: 'redis', name: 'Redis' } as const;
const npm = { ecosystem: 'npm', slug: 'redis-js', name: 'redis' } as const;
const pypi = { ecosystem: 'pypi', slug: 'redis-py', name: 'redis' } as const;
const next = { ecosystem: 'npm', slug: 'next', name: 'next' } as const;
const all = [database, npm, pypi, next];

describe('packageLabel', () => {
	it('이름이 같은 패키지가 있으면 저장소 이름을 붙인다', () => {
		expect(packageLabel(npm, all)).toBe('redis (npm)');
		expect(packageLabel(pypi, all)).toBe('redis (PyPI)');
	});

	it('대소문자만 다른 이름도 같은 이름으로 본다', () => {
		expect(packageLabel(npm, [database, npm])).toBe('redis (npm)');
	});

	it('이름이 하나뿐이거나 저장소가 없는 제품은 이름만 적는다', () => {
		expect(packageLabel(next, all)).toBe('next');
		expect(packageLabel(database, all)).toBe('Redis');
	});

	it('등록된 패키지의 제목은 대소문자를 가리지 않아도 서로 다르다', () => {
		const { packages } = JSON.parse(readFileSync('static/data/index.json', 'utf8')) as SiteIndex;
		const labels = packages.map((summary) => packageLabel(summary, packages).toLowerCase());
		expect(labels.filter((label, index) => labels.indexOf(label) !== index)).toEqual([]);
	});
});
