import { describe, expect, it } from 'vitest';
import { findTranslation, sourceHash } from './shared.ts';

const mysql = { title: 'Integer overflow in OpenSSL', summary: 'Before 1.0.2h.' };
const nodejs = { title: 'EVP_EncodeUpdate overflow', summary: 'An overflow can occur.' };
const translated = (text: typeof mysql, title: string) => ({
	source: sourceHash(text),
	title,
	summary: title
});

describe('findTranslation', () => {
	const translations = {
		'CVE-2016-2105': translated(mysql, 'OpenSSL의 정수 오버플로'),
		[`CVE-2016-2105#${sourceHash(nodejs)}`]: translated(nodejs, 'EVP_EncodeUpdate 오버플로')
	};

	it('같은 번호라도 원문마다 그 원문의 번역을 준다', () => {
		expect(findTranslation(translations, 'CVE-2016-2105', mysql)?.title).toBe('OpenSSL의 정수 오버플로');
		expect(findTranslation(translations, 'CVE-2016-2105', nodejs)?.title).toBe('EVP_EncodeUpdate 오버플로');
	});

	it('원문이 바뀌었거나 번역이 없으면 주지 않는다', () => {
		const changed = { ...mysql, summary: 'Before 1.0.2i.' };
		expect(findTranslation(translations, 'CVE-2016-2105', changed)).toBeUndefined();
		expect(findTranslation(translations, 'CVE-2016-2106', mysql)).toBeUndefined();
	});
});
