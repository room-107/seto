import { describe, expect, it } from 'vitest';
import { findDuplicateSlugs, findFileLikeSlugs, targets } from '../../seto.config.ts';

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

	it('겹치는 이름을 찾는다. 대소문자는 가리지 않는다', () => {
		expect(
			findDuplicateSlugs([
				{ ecosystem: 'npm', name: 'redis', role: 'backend' },
				{ ecosystem: 'db', name: 'Redis', role: 'server' }
			])
		).toEqual(['redis']);
	});
});
