import { describe, expect, it } from 'vitest';
import { checkChunk, rejectReason, warnings } from './checks.ts';

const source = {
	id: 'GHSA-aaaa-bbbb-cccc',
	title: 'Prototype Pollution in lodash',
	summary: 'Versions of lodash before 4.17.11 are vulnerable to prototype pollution (CVE-2018-16487).'
};
const good = {
	id: source.id,
	title: 'lodash의 프로토타입 오염',
	summary: 'lodash 4.17.11 이전 버전은 프로토타입 오염에 취약합니다(CVE-2018-16487).'
};

describe('checkChunk', () => {
	it('항목 수와 id 순서가 같으면 통과한다', () => {
		expect(checkChunk([source], [good])).toBeUndefined();
	});

	it('항목이 빠지거나 id가 다르면 이유를 준다', () => {
		expect(checkChunk([source], [])).toContain('항목 수');
		expect(checkChunk([source], [{ ...good, id: 'GHSA-xxxx-xxxx-xxxx' }])).toContain('id');
		expect(checkChunk([source], { items: [] })).toContain('배열');
	});
});

describe('rejectReason', () => {
	it('번역된 글은 받는다', () => {
		expect(rejectReason(source, good, 'ko')).toBeUndefined();
	});

	it('비었거나 영어 그대로면 받지 않는다', () => {
		expect(rejectReason(source, { ...good, summary: ' ' }, 'ko')).toContain('비어');
		expect(rejectReason(source, { ...good, summary: source.summary }, 'ko')).toContain('번역되지');
	});

	it('원문이 식별자뿐이면 그대로여도 받는다', () => {
		const identifier = { id: 'X', title: 'CVE-2020-1234', summary: '' };
		expect(rejectReason(identifier, { ...identifier }, 'ko')).toBeUndefined();
	});
});

describe('일본어', () => {
	const japanese = {
		id: source.id,
		title: 'lodash のプロトタイプ汚染',
		summary: 'lodash 4.17.11 より前のバージョンはプロトタイプ汚染に対して脆弱です(CVE-2018-16487)。'
	};

	it('일본어 글자가 있으면 번역으로 받고, 한국어 번역은 받지 않는다', () => {
		expect(rejectReason(source, japanese, 'ja')).toBeUndefined();
		expect(rejectReason(source, good, 'ja')).toContain('번역되지');
	});

	it('문장으로 끝나는 제목과 직역 표현을 알린다', () => {
		expect(warnings(source, japanese, 'ja')).toEqual([]);
		expect(
			warnings(
				source,
				{
					...japanese,
					title: 'lodash でプロトタイプ汚染が発生する',
					summary: `${japanese.summary}攻撃者は任意のコードを実行することができます。`
				},
				'ja'
			)
		).toEqual(['summary: 직역 표현 することができ', 'title: 명사로 끝나지 않는다']);
	});
});

describe('warnings', () => {
	it('문제가 없으면 비어 있다', () => {
		expect(warnings(source, good, 'ko')).toEqual([]);
	});

	it('빠진 버전과 번호, 직역 표현, 명사로 끝나지 않는 제목을 알린다', () => {
		const found = warnings(source, {
			id: source.id,
			title: 'lodash에서 프로토타입 오염 가능',
			summary: 'lodash는 이로 인해 프로토타입 오염에 취약합니다.'
		}, 'ko');
		expect(found).toEqual([
			'summary: 번호 빠짐 CVE-2018-16487',
			'summary: 버전 빠짐 4.17.11',
			'summary: 직역 표현 이로 인해',
			'title: 명사로 끝나지 않는다'
		]);
	});
});
