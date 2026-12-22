/**
 * 번역 결과 묶음을 검사해 확정된 번역(translations/{언어}.json)에 합치고 화면용 파일을 다시 만든다.
 *   node scripts/translate/merge.ts ko
 * 구조가 틀린 묶음과 번역되지 않은 항목은 받지 않는다. 그 항목은 다음 prepare에서 다시 묶인다.
 * 경고(번호나 버전 빠짐, 직역 표현)는 받은 뒤 .cache/translate/{언어}/warnings.txt 에 적는다.
 */
import { readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildTranslatedFiles } from './build.ts';
import { checkChunk, rejectReason, warnings, type Translated } from './checks.ts';
import {
	parseLanguage,
	readJson,
	readTranslations,
	sourceHash,
	workDir,
	writeTranslations,
	type SourceText
} from './shared.ts';

const language = parseLanguage(process.argv[2]);
const base = workDir(language);
const translations = await readTranslations(language);

let accepted = 0;
const rejected: string[] = [];
const warned: string[] = [];
const missing: string[] = [];

for (const name of (await readdir(path.join(base, 'in'))).sort()) {
	const source = await readJson<SourceText[]>(path.join(base, 'in', name));
	let translated: Translated[];
	try {
		translated = await readJson<Translated[]>(path.join(base, 'out', name));
	} catch (error) {
		const absent = (error as NodeJS.ErrnoException).code === 'ENOENT';
		(absent ? missing : rejected).push(absent ? name : `${name}: JSON을 읽지 못했다`);
		continue;
	}
	const broken = checkChunk(source, translated);
	if (broken) {
		rejected.push(`${name}: ${broken}`);
		continue;
	}
	source.forEach((text, index) => {
		const item = translated[index];
		const reason = rejectReason(text, item, language);
		if (reason) {
			rejected.push(`${name} ${text.id} ${reason}`);
			return;
		}
		warned.push(...warnings(text, item, language).map((warning) => `${name} ${text.id} ${warning}`));
		translations[text.id] = {
			source: sourceHash(text),
			title: item.title.trim(),
			summary: item.summary.trim()
		};
		accepted++;
	});
}

await writeTranslations(language, translations);
await writeFile(path.join(base, 'warnings.txt'), `${warned.join('\n')}\n`);
const [built] = (await buildTranslatedFiles()).filter((result) => result.language === language);

console.log(`${language}: 받은 번역 ${accepted}건, 받지 않은 것 ${rejected.length}건, 경고 ${warned.length}건`);
if (missing.length) console.log(`결과가 없는 묶음 ${missing.length}개: ${missing.join(' ')}`);
for (const line of rejected) console.log(`받지 않음 ${line}`);
console.log(`화면용 번역 ${built.translated}/${built.total}건`);
if (rejected.length || missing.length) process.exitCode = 1;
