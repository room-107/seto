import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { INDEXNOW_KEY } from './site.ts';

describe('IndexNow 키', () => {
	it('static/{키}.txt 가 같은 키를 담고 있다', () => {
		expect(readFileSync(`static/${INDEXNOW_KEY}.txt`, 'utf8').trim()).toBe(INDEXNOW_KEY);
	});
});
