/**
 * 번역할 항목을 묶음 파일로 나눈다. 이미 번역했고 원문이 그대로인 항목은 뺀다.
 *   node scripts/translate/prepare.ts ko
 * 묶음은 .cache/translate/{언어}/in/000.json 처럼 쌓인다. 번역 결과는 같은 이름으로 out/에 쓴다.
 */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
	loadSourceTexts,
	parseLanguage,
	readTranslations,
	sourceHash,
	workDir,
	type SourceText
} from './shared.ts';

/** 묶음 하나에 담는 원문 글자 수와 항목 수의 상한. 에이전트 하나가 한 번에 번역하는 양이다. */
const CHUNK_CHARS = 22_000;
const CHUNK_ITEMS = 60;

const language = parseLanguage(process.argv[2]);
const translations = await readTranslations(language);
const texts = await loadSourceTexts();
const pending = texts.filter((text) => translations[text.id]?.source !== sourceHash(text));

const chunks: SourceText[][] = [];
let size = 0;
for (const text of pending) {
	const length = text.title.length + text.summary.length;
	const last = chunks.at(-1);
	if (!last || size + length > CHUNK_CHARS || last.length >= CHUNK_ITEMS) {
		chunks.push([text]);
		size = length;
	} else {
		last.push(text);
		size += length;
	}
}

const base = workDir(language);
await rm(path.join(base, 'in'), { recursive: true, force: true });
await rm(path.join(base, 'out'), { recursive: true, force: true });
await mkdir(path.join(base, 'in'), { recursive: true });
await mkdir(path.join(base, 'out'), { recursive: true });
await Promise.all(
	chunks.map((chunk, index) =>
		writeFile(
			path.join(base, 'in', `${String(index).padStart(3, '0')}.json`),
			JSON.stringify(chunk, null, 1)
		)
	)
);
console.log(
	`${language}: 전체 ${texts.length}건 중 번역할 ${pending.length}건을 묶음 ${chunks.length}개로 나눴다 (${base})`
);
