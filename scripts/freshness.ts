/**
 * 제조사가 최근에 알린 취약점이 표에 다 있는지 본다. 빠진 것이 있으면 수집 출처가 뒤처진 것이다.
 * verify는 표가 출처와 같은지만 봐서, 출처에 빠진 취약점은 찾지 못한다.
 *   node scripts/freshness.ts
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { PackageData } from '#lib/data/types.ts';
import { ANNOUNCED, findAbsent } from './collect/announced.ts';

const DATA_DIR = path.join(import.meta.dirname, '../static/data');

const results = await Promise.all(
	Object.keys(ANNOUNCED).map(async (key) => {
		try {
			const data = JSON.parse(
				await readFile(path.join(DATA_DIR, `${key}.json`), 'utf8')
			) as PackageData;
			const absent = await findAbsent(key, data);
			return absent.length
				? { ok: false, line: `빠짐 ${key}: ${absent.length}건 [${absent}]` }
				: { ok: true, line: `최신 ${key}` };
		} catch (error) {
			return { ok: false, line: `확인 못 함 ${key}: ${error instanceof Error ? error.message : error}` };
		}
	})
);
for (const { line } of results) console.log(line);
if (results.some(({ ok }) => !ok)) process.exitCode = 1;
