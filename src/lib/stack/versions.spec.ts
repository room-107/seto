import { describe, expect, it } from 'vitest';
import type { EcosystemId, PackageData } from '#lib/data/types.ts';
import { findListed, matchPin, matchTag } from './versions.ts';

/** `!`로 끝나면 시험판이다. */
const listed = (ecosystem: EcosystemId, ...versions: string[]) =>
	({
		ecosystem,
		versions: versions.map((text) => ({
			version: text.replace('!', ''),
			released: '',
			line: '',
			vulns: [],
			...(text.endsWith('!') ? { prerelease: true } : {})
		}))
	}) as Pick<PackageData, 'ecosystem' | 'versions'>;

const postgres = listed('db', '17.0', '16.10', '16.2', '16.1', '15.4', '18beta1!');
const node = listed('db', '22.11.0', '22.1.0', '20.18.1');

describe('이미지 태그', () => {
	it.each([
		[postgres, '16.1', '16.1'],
		[postgres, '16.1-alpine3.20', '16.1'],
		[node, 'v22.11.0', '22.11.0'],
		[node, '22.11.0-bookworm-slim', '22.11.0'],
		[listed('go', 'v3.5.5', 'v3.5.4'), '3.5.5', 'v3.5.5'],
		[listed('maven', '3.8.0.Final', '3.8.0'), '3.8.0.Final', '3.8.0.Final'],
		[listed('db', '9.4.54.v20240208', '9.4.53.v20231009'), '9.4.54-jre17', '9.4.54.v20240208'],
		[listed('db', '17.0.13+11', '17.0.12+7'), '17.0.13_11-jre-alpine', '17.0.13+11'],
		[listed('db', '17.0.13+11', '17.0.12+7'), '17.0.13', '17.0.13+11']
	])('%#: %s는 %s로 정해진다', (data, tag, version) => {
		expect(matchTag(data, tag)).toEqual({ version });
	});

	it('앞자리만 적힌 태그는 그 가운데 어느 것인지 묻는다', () => {
		expect(matchTag(postgres, '16')).toEqual({
			reason: 'series',
			detail: '16',
			candidates: ['16.10', '16.2', '16.1']
		});
		expect(matchTag(node, '22.1')).toEqual({
			reason: 'series',
			detail: '22.1',
			candidates: ['22.1.0']
		});
	});

	it('버전이 없는 태그는 고정된 버전이 아니다', () => {
		for (const tag of ['latest', 'alpine', 'lts-alpine', 'pg16']) {
			expect(matchTag(postgres, tag)).toMatchObject({ reason: 'floating', detail: tag });
		}
	});

	it('시험판이나 보안 빌드를 정식 버전으로 읽지 않는다', () => {
		expect(matchTag(node, '22.11.0-rc1')).toMatchObject({ reason: 'unlisted' });
		expect(matchTag(node, '22.11.0-security-01')).toMatchObject({ reason: 'unlisted' });
	});

	it('목록에 없는 버전은 가까운 버전으로 바꾸지 않는다', () => {
		expect(matchTag(node, '22.99.0')).toMatchObject({ reason: 'unlisted' });
		expect(matchTag(postgres, '9')).toMatchObject({ reason: 'unlisted' });
	});
});

describe('정해진 버전', () => {
	it('표기가 달라도 저장소의 규칙으로 같으면 찾는다', () => {
		expect(findListed(listed('pypi', '4.2'), '4.2.0')).toBe('4.2');
		expect(findListed(listed('go', 'v24.0.7+incompatible'), 'v24.0.7')).toBe(
			'v24.0.7+incompatible'
		);
		expect(findListed(listed('npm', '1.2.3'), '1.2.4')).toBeUndefined();
	});
});

describe('범위로 적힌 버전', () => {
	const range = { kind: 'open', reason: 'range' } as const;
	const all = ['3.0.0', '2.1.0', '2.0.5', '1.9.0', '1.2.9', '1.2.3', '0.3.1', '0.2.5'];

	it.each([
		['npm', '^1.2.3', '1.2.3', ['1.9.0', '1.2.9', '1.2.3']],
		// 적힌 버전이 배포되지 않았으면 그다음으로 낮은 버전이다.
		['npm', '^1.2.4', '1.2.9', ['1.9.0', '1.2.9']],
		['npm', '~1.2.3', '1.2.3', ['1.2.9', '1.2.3']],
		['npm', '^0.2.0', '0.2.5', ['0.2.5']],
		['npm', '1.x', '1.2.3', ['1.9.0', '1.2.9', '1.2.3']],
		['npm', '1.2', '1.2.3', ['1.2.9', '1.2.3']],
		['npm', '>=2 <3', '2.0.5', ['2.1.0', '2.0.5']],
		['npm', '>1.2', '1.9.0', ['3.0.0', '2.1.0', '2.0.5', '1.9.0']],
		['npm', '1.2.4 - 2.0', '1.2.9', ['2.0.5', '1.9.0', '1.2.9']],
		['npm', '^2.0.0 || ^1.0.0', '1.2.3', ['2.1.0', '2.0.5', '1.9.0', '1.2.9', '1.2.3']],
		['pypi', '>=1.2.3,<2', '1.2.3', ['1.9.0', '1.2.9', '1.2.3']],
		['pypi', '>= 1.2, != 1.2.3, < 2', '1.2.9', ['1.9.0', '1.2.9']],
		['pypi', '~=1.2.3', '1.2.3', ['1.2.9', '1.2.3']],
		['pypi', '~=1.2', '1.2.3', ['1.9.0', '1.2.9', '1.2.3']],
		['pypi', '==2.*', '2.0.5', ['2.1.0', '2.0.5']],
		['rubygems', '~> 1.2', '1.2.3', ['1.9.0', '1.2.9', '1.2.3']],
		['rubygems', '~> 1.2.4', '1.2.9', ['1.2.9']],
		['packagist', '~1.2', '1.2.3', ['1.9.0', '1.2.9', '1.2.3']],
		['packagist', '^1.0 | ^2.0', '1.2.3', ['2.1.0', '2.0.5', '1.9.0', '1.2.9', '1.2.3']],
		['crates', '1.2.4', '1.2.9', ['1.9.0', '1.2.9']],
		['crates', '>=1.2.4, <2', '1.2.9', ['1.9.0', '1.2.9']],
		['maven', '[1.2.4,2.1.0)', '1.2.9', ['2.0.5', '1.9.0', '1.2.9']],
		['maven', '(1.2.9,2.0.5]', '1.9.0', ['2.0.5', '1.9.0']],
		['maven', '[0.3,1.0),[2.0,)', '0.3.1', ['3.0.0', '2.1.0', '2.0.5', '0.3.1']],
		['maven', '[1.2,2.0[', '1.2.3', ['1.9.0', '1.2.9', '1.2.3']],
		['maven', '1.2.+', '1.2.3', ['1.2.9', '1.2.3']],
		['nuget', '[2.0.0,3.0.0)', '2.0.5', ['2.1.0', '2.0.5']],
		['nuget', '2.*', '2.0.5', ['2.1.0', '2.0.5']]
	] as [EcosystemId, string, string, string[]][])(
		'%s의 %s는 %s부터다',
		(ecosystem, written, floor, candidates) => {
			expect(matchPin(listed(ecosystem, ...all), range, written)).toEqual({ floor, candidates });
		}
	);

	it.each([
		['npm', '<2', ['1.9.0', '1.2.9', '1.2.3', '0.3.1', '0.2.5']],
		['npm', '<1 || ^2.0.0', ['2.1.0', '2.0.5', '0.3.1', '0.2.5']],
		['npm', '>=0.0.0', all],
		['npm', 'x', all],
		['pypi', '!=1.2.3', all.filter((version) => version !== '1.2.3')],
		['pypi', '>=0', all],
		['maven', '(,1.0]', ['0.3.1', '0.2.5']],
		['maven', '+', all],
		// 범위에 드는 버전이 없거나 다 읽지 못하면 전부 고를 수 있다.
		['npm', '^9.0.0', all],
		['npm', '아무 말', all],
		['npm', 'catalog:', all],
		['packagist', 'dev-main', all],
		['packagist', '^1.2@dev', all],
		['pypi', '>=1.2.3 이상', all],
		// 저장하면서 뒤가 잘렸을 수 있다.
		['npm', '^1.2.3 || '.repeat(20).slice(0, 80), all]
	] as [EcosystemId, string, string[]][])(
		'%s의 %s는 아래쪽을 알 수 없어 고르게 한다',
		(ecosystem, written, candidates) => {
			expect(matchPin(listed(ecosystem, ...all), range, written)).toEqual({
				reason: 'range',
				candidates
			});
		}
	);

	it('시험판은 범위가 그 번호의 시험판에서 시작할 때만 든다', () => {
		const multer = listed('npm', '2.0.0', '2.0.0-rc.1!', '1.4.5-lts.2!', '1.4.5-lts.1!', '1.4.4');
		expect(matchPin(multer, range, '^1.4.5-lts.1')).toEqual({
			floor: '1.4.5-lts.1',
			candidates: ['1.4.5-lts.2', '1.4.5-lts.1']
		});
		expect(matchPin(multer, range, '>=1.4.4')).toEqual({
			floor: '1.4.4',
			candidates: ['2.0.0', '1.4.4']
		});
		// 정식으로 배포되지 않은 버전은 시험판으로 대신하지 않는다.
		expect(matchPin(multer, range, '^1.4.5')).toMatchObject({ reason: 'range' });
		expect(matchPin(listed('pypi', '2.1', '2.0', '2.0rc1!'), range, '>=2.0b1')).toMatchObject({
			floor: '2.0rc1'
		});
	});
});
