import { describe, expect, it } from 'vitest';
import {
	nextHomeSort,
	nextSort,
	patchSearch,
	readCheckQuery,
	readHomeQuery,
	readPackageQuery
} from './query.ts';

describe('readPackageQuery', () => {
	it('주소에 없는 값은 기본값이다', () => {
		expect(readPackageQuery(new URLSearchParams())).toEqual({
			q: '',
			major: '',
			status: undefined,
			pre: false,
			eol: false,
			sort: undefined,
			at: '',
			in: '',
			rel: false,
			cve: '',
			view: undefined,
			from: '',
			to: '',
			bom: ''
		});
	});

	it('비교와 의존성 화면의 버전을 읽고 모르는 화면은 버린다', () => {
		expect(readPackageQuery(new URLSearchParams('view=compare&from=16.1&to=16.16'))).toMatchObject({
			view: 'compare',
			from: '16.1',
			to: '16.16'
		});
		expect(readPackageQuery(new URLSearchParams('view=dependencies&bom=3.5.0'))).toMatchObject({
			view: 'dependencies',
			bom: '3.5.0'
		});
		expect(readPackageQuery(new URLSearchParams('view=chart')).view).toBeUndefined();
	});

	it('필터, 정렬, 모달 상태를 읽는다', () => {
		const query = readPackageQuery(
			new URLSearchParams('major=14&status=affected&pre=1&sort=-cvss&at=14.1.0&cve=CVE-2025-1')
		);
		expect(query).toMatchObject({
			major: '14',
			status: 'affected',
			pre: true,
			sort: { key: 'cvss', direction: 'descending' },
			at: '14.1.0',
			cve: 'CVE-2025-1'
		});
	});

	it('지원 종료 버전은 eol=1일 때만 보인다', () => {
		expect(readPackageQuery(new URLSearchParams('eol=0')).eol).toBe(false);
		expect(readPackageQuery(new URLSearchParams('eol=1')).eol).toBe(true);
	});

	it('모르는 상태와 정렬 기준은 버린다', () => {
		const query = readPackageQuery(new URLSearchParams('status=urgent&sort=-name'));
		expect(query.status).toBeUndefined();
		expect(query.sort).toBeUndefined();
	});
});

describe('readHomeQuery', () => {
	it('역할, 언어, 검색어를 읽고 모르는 값은 버린다', () => {
		expect(readHomeQuery(new URLSearchParams('role=backend&lang=java&q=spring'))).toEqual({
			q: 'spring',
			role: 'backend',
			lang: 'java',
			sort: undefined
		});
		expect(readHomeQuery(new URLSearchParams('lang=cobol')).lang).toBeUndefined();
		expect(readHomeQuery(new URLSearchParams('sort=-total')).sort).toEqual({
			key: 'total',
			direction: 'descending'
		});
		expect(readHomeQuery(new URLSearchParams('sort=-epss')).sort).toBeUndefined();
	});
});

describe('patchSearch', () => {
	it('바뀐 값만 덮어쓰고 나머지는 둔다', () => {
		const current = new URLSearchParams('major=14&q=cve');
		expect(patchSearch(current, { status: 'affected' })).toBe('?major=14&q=cve&status=affected');
	});

	it('빈 값은 주소에서 뺀다', () => {
		const current = new URLSearchParams('major=14&pre=1');
		expect(patchSearch(current, { major: '', pre: false })).toBe('');
	});

	it('지원 종료는 켤 때만 주소에 남긴다', () => {
		expect(patchSearch(new URLSearchParams('major=14'), { eol: true })).toBe('?major=14&eol=1');
		expect(patchSearch(new URLSearchParams('major=14&eol=1'), { eol: false })).toBe('?major=14');
	});

	it('정렬은 내림차순에 -를 붙인다', () => {
		const empty = new URLSearchParams();
		expect(patchSearch(empty, { sort: { key: 'epss', direction: 'descending' } })).toBe(
			'?sort=-epss'
		);
		expect(patchSearch(empty, { sort: { key: 'epss', direction: 'ascending' } })).toBe(
			'?sort=epss'
		);
	});
});

describe('nextSort', () => {
	it('내림차순, 오름차순, 정렬 없음 순으로 돈다', () => {
		const first = nextSort(undefined, 'total');
		expect(first).toEqual({ key: 'total', direction: 'descending' });
		const second = nextSort(first, 'total');
		expect(second).toEqual({ key: 'total', direction: 'ascending' });
		expect(nextSort(second, 'total')).toBeUndefined();
	});

	it('다른 열을 누르면 그 열의 내림차순부터다', () => {
		expect(nextSort({ key: 'total', direction: 'ascending' }, 'cvss')).toEqual({
			key: 'cvss',
			direction: 'descending'
		});
	});
});

describe('readCheckQuery', () => {
	it('결과 화면과 필터를 읽고 모르는 값은 버린다', () => {
		expect(readCheckQuery(new URLSearchParams('view=result&kind=server&status=affected'))).toEqual({
			share: '',
			result: true,
			kind: 'server',
			status: 'affected'
		});
		expect(readCheckQuery(new URLSearchParams('s=abcdefgh&view=x&kind=x&status=x'))).toEqual({
			share: 'abcdefgh',
			result: false,
			kind: undefined,
			status: undefined
		});
	});
});

describe('nextHomeSort', () => {
	it('이름은 오름차순부터, 나머지는 큰 것부터 시작해 끝까지 누르면 기본으로 돌아온다', () => {
		const byName = nextHomeSort(undefined, 'name');
		expect(byName).toEqual({ key: 'name', direction: 'ascending' });
		const backward = nextHomeSort(byName, 'name');
		expect(backward).toEqual({ key: 'name', direction: 'descending' });
		expect(nextHomeSort(backward, 'name')).toBeUndefined();

		const byTotal = nextHomeSort(byName, 'total');
		expect(byTotal).toEqual({ key: 'total', direction: 'descending' });
		const upward = nextHomeSort(byTotal, 'total');
		expect(upward).toEqual({ key: 'total', direction: 'ascending' });
		expect(nextHomeSort(upward, 'total')).toBeUndefined();
	});
});
