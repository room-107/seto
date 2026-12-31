import { describe, expect, it } from 'vitest';
import { excerpt, firstSentence } from './text.ts';

describe('excerpt', () => {
	it('첫 문단을 통째로 뽑고 뒤 문단은 버린다', () => {
		const markdown = 'First sentence. Second sentence.\n\nSecond paragraph.';
		expect(excerpt(markdown)).toBe('First sentence. Second sentence.');
	});

	it('첫 문단이 한 문장뿐이면 다음 문단까지 붙인다', () => {
		const markdown = 'Only one sentence.\n\nMore detail here. And more.\n\nThird paragraph.';
		expect(excerpt(markdown)).toBe('Only one sentence. More detail here. And more.');
	});

	it('목록은 붙이지 않고 그다음 글 문단을 붙인다', () => {
		const markdown = 'Affected packages below.\n\n- a\n- b\n\n### Patches\n\nFixed in 1.2.3.';
		expect(excerpt(markdown)).toBe('Affected packages below. Fixed in 1.2.3.');
	});

	it('제목 줄, 이름만 적은 줄, 양식의 안내 문구는 건너뛴다', () => {
		const markdown = [
			'### Impact',
			'_What kind of vulnerability is it? Who is impacted?_',
			'**Summary**',
			'Attackers can read arbitrary files.'
		].join('\n\n');
		expect(excerpt(markdown)).toBe('Attackers can read arbitrary files.');
	});

	it('원문 주소만 알리는 줄은 건너뛴다', () => {
		const markdown =
			'(This advisory is canonically <https://advisories.example.com/secnote-2026-01.txt>)\n\nThe server crashes. Update now.';
		expect(excerpt(markdown)).toBe('The server crashes. Update now.');
	});

	it('코드 표기 안의 글자는 그대로 둔다', () => {
		expect(excerpt('Setting `__proto__` via `<script>` and a_b pollutes **all** objects.')).toBe(
			'Setting __proto__ via <script> and a_b pollutes all objects.'
		);
	});

	it('이름 앞에 붙은 밑줄은 두고, 글을 감싼 밑줄만 뺀다', () => {
		expect(excerpt('It checks only its _bsontype property, such as {"_bsontype":"ObjectID"}.')).toBe(
			'It checks only its _bsontype property, such as {"_bsontype":"ObjectID"}.'
		);
		expect(excerpt('This is _very_ important and __really bold__ text.')).toBe(
			'This is very important and really bold text.'
		);
	});

	it('코드 표기가 없는 __proto__ 같은 이름은 강조 표시로 보지 않는다', () => {
		const text = 'Attackers who supply a model file containing a __proto__ block can set properties.';
		expect(excerpt(text)).toBe(text);
	});

	it('와일드카드와 포인터의 별표는 두고, 글을 감싼 별표만 뺀다', () => {
		for (const text of [
			'It leaves the * and # wildcards unescaped. Users can connect with a client ID of * or # and subscribe.',
			'The *printf functions and *scanf functions are affected.',
			'Versions 1.* and 2.* match *.example.com and /static/*/img/*.',
			'The "-gen-*" or "-gnat*" flags are allowed when origins = "*" or hosts = "*" is set.'
		]) {
			expect(excerpt(text)).toBe(text);
		}
		expect(excerpt('**Note:** this is *very* important, ***really***.')).toBe(
			'Note: this is very important, really.'
		);
		expect(excerpt('**An *inner* mark\nover two lines** is removed.')).toBe(
			'An inner mark over two lines is removed.'
		);
	});

	it('부등호와 본문이 말하는 태그 이름은 두고, 서식으로 쓴 HTML만 뺀다', () => {
		for (const text of [
			'The parser mishandles a <template> element. Input with nested <svg> tags can reach <script> blocks.',
			'On Python < 3.11 the check is skipped. Upgrade to Python >= 3.11 or > 2.0 of the library.',
			'Splitting and joining with <br> tags. The file is /proc/<pid>/cmdline.'
		]) {
			expect(excerpt(text)).toBe(text);
		}
		expect(excerpt('<p>First <b>bold</b> part.</p>\n<p>Second<br/>part.</p>')).toBe(
			'First bold part. Second part.'
		);
		expect(excerpt('See <https://example.com/a>. It is fixed.\n<img width="4" src="https://example.com/b.png" />')).toBe(
			'See https://example.com/a. It is fixed.'
		);
		expect(excerpt('It leaks memory. Update now.\n<!-- _What > kind_\nof -->')).toBe(
			'It leaks memory. Update now.'
		);
	});

	it('코드 표기로 시작하는 짧은 문단도 문단으로 친다', () => {
		expect(excerpt('`tokio::io::ReadHalf<T>::unsplit` can violate the `Pin` contract')).toBe(
			'tokio::io::ReadHalf<T>::unsplit can violate the Pin contract'
		);
	});

	it('코드 블록 앞의 쌍점은 문장을 맺거나 짧은 도입구째로 뺀다', () => {
		expect(
			excerpt('The operator is vulnerable to a division by zero error:\n\n```\ncode\n```\n\nNext.')
		).toBe('The operator is vulnerable to a division by zero error. Next.');
		expect(excerpt('The parser is wrong (fixed in v7.0.7). A crafted input such as:\n\n```\nx\n```')).toBe(
			'The parser is wrong (fixed in v7.0.7).'
		);
	});

	it('상한 안에 문장 끝이 없으면 자르지 않고 그 문장 끝까지 둔다', () => {
		const long = `${'word '.repeat(40).trim()}.`;
		expect(excerpt(`${long} Next sentence.`, 100)).toBe(long);
		expect(excerpt('word '.repeat(40).trim(), 100)).toBe('word '.repeat(40).trim());
	});

	it('상한을 넘는 문단은 문장 끝에서 끊는다', () => {
		const sentence = 'This sentence is exactly forty characters. ';
		expect(excerpt(sentence.repeat(10), 100)).toBe(sentence.repeat(2).trim());
	});
});

describe('firstSentence', () => {
	it('첫 문장을 길이와 상관없이 통째로 준다', () => {
		const sentence = `PostgreSQL ${'allows remote attackers to do many things and '.repeat(4)}more.`;
		expect(firstSentence(`${sentence} Versions before 9.6.3 are affected.`)).toBe(sentence);
	});

	it('줄임말과 버전 번호의 마침표에서 끊지 않는다', () => {
		expect(firstSentence('Some functions, e.g. foo() in 9.6.x, leak memory. Second.')).toBe(
			'Some functions, e.g. foo() in 9.6.x, leak memory.'
		);
	});

	it('마침표가 없으면 글 전체다', () => {
		expect(firstSentence('  Buffer overflow\nin the parser ')).toBe('Buffer overflow in the parser');
	});
});
