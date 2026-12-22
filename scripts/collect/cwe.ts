import { inflateRawSync } from 'node:zlib';
import { request } from './http.ts';

/** MITRE CWE 목록(연구 관점, 1000번 보기). 약점마다 번호와 이름이 있다. */
const CSV_ZIP_URL = 'https://cwe.mitre.org/data/csv/1000.csv.zip';

export type CweNames = Map<string, string>;

/** zip 안의 첫 파일을 푼다. MITRE의 zip은 파일 하나짜리다. */
function unzipFirst(zip: Buffer): Buffer {
	const LOCAL_HEADER = 0x04034b50;
	if (zip.readUInt32LE(0) !== LOCAL_HEADER) throw new Error('zip 형식이 아니다');
	const method = zip.readUInt16LE(8);
	const compressedSize = zip.readUInt32LE(18);
	const nameLength = zip.readUInt16LE(26);
	const extraLength = zip.readUInt16LE(28);
	const start = 30 + nameLength + extraLength;
	// 크기를 뒤에 적는 zip은 0이 들어 있다. 그때는 끝까지 풀어 본다.
	const body = compressedSize ? zip.subarray(start, start + compressedSize) : zip.subarray(start);
	if (method === 0) return body;
	if (method === 8) return inflateRawSync(body, { finishFlush: 2 });
	throw new Error(`zip 압축 방식 ${method}은 풀 수 없다`);
}

/** 따옴표 안의 쉼표를 지키며 첫 두 칸(번호, 이름)만 읽는다. */
function firstTwoCells(line: string): [string, string] | undefined {
	const cells: string[] = [];
	let current = '';
	let quoted = false;
	for (let index = 0; index < line.length && cells.length < 2; index++) {
		const char = line[index];
		if (char === '"') {
			if (quoted && line[index + 1] === '"') {
				current += '"';
				index++;
			} else quoted = !quoted;
		} else if (char === ',' && !quoted) {
			cells.push(current);
			current = '';
		} else current += char;
	}
	if (cells.length < 2 && current) cells.push(current);
	return cells.length === 2 ? [cells[0], cells[1]] : undefined;
}

export async function loadCweNames(): Promise<CweNames> {
	const zip = Buffer.from(await (await request(CSV_ZIP_URL)).arrayBuffer());
	const csv = unzipFirst(zip).toString('utf8');
	const names: CweNames = new Map();
	for (const line of csv.split('\n').slice(1)) {
		const cells = firstTwoCells(line);
		if (cells && /^\d+$/.test(cells[0])) names.set(`CWE-${cells[0]}`, cells[1].trim());
	}
	if (names.size < 500) throw new Error(`CWE 이름이 ${names.size}개뿐이다`);
	return names;
}
