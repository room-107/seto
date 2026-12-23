import { compareWithoutBuild, jdkScheme } from '#lib/versions/jdk.ts';

/**
 * OpenJDK 취약점 공지. 회차마다 머리말에 "The affected versions are 21.0.4, 17.0.12, 8u422, and earlier"가
 * 있고, 표에 CVE마다 해당하는 계열이 점으로 표시돼 있다.
 */
export type OpenjdkEntry = {
	id: string;
	/** 공지한 날. */
	date: string;
	cvss?: { score: number; version: string; vector: string };
	/**
	 * 해당하는 계열과 머리말에 적힌 그 계열의 상한. 상한이 빠진 회차가 있다
	 * (2021-10-19는 표에 17이 있는데 머리말에는 17이 없다).
	 */
	affected: { line: string; lastAffected?: string }[];
};

const text = (html: string) =>
	html
		.replace(/<[^>]+>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

/** 공지는 `NHNNUHHH`처럼 값만 이 순서로 적는다. */
const METRICS = ['AV', 'AC', 'PR', 'UI', 'S', 'C', 'I', 'A'];
const SHORT_VECTOR = /^[NALP][LH][NLH][NR][UC][NLH]{3}$/;

/** 줄여 적은 CVSS 3.x 벡터를 푼다. 읽을 수 없으면 undefined다. */
export function expandVector(short: string, version: string): string | undefined {
	if (!SHORT_VECTOR.test(short)) return undefined;
	return `CVSS:${version}/${METRICS.map((metric, index) => `${metric}:${short[index]}`).join('/')}`;
}

/** 머리말의 상한 버전을 계열마다 읽는다. */
function readBounds(html: string): Map<string, string> {
	const list = /affected versions are (.*?),? and earlier/.exec(text(html))?.[1];
	if (!list) throw new Error('OpenJDK 공지에서 해당 버전 문장을 찾지 못했다');
	return new Map(
		list.split(',').map((item) => {
			const version = jdkScheme.normalize(item);
			if (!version) throw new Error(`OpenJDK 공지의 버전을 읽지 못했다: ${item}`);
			return [jdkScheme.line(version), version];
		})
	);
}

/**
 * 공지 한 회분을 읽는다. JDK 본체의 표만 보고, 뒤에 따로 있는 OpenJFX 표는 보지 않는다.
 * 형식이 바뀌었으면 취약점이 조용히 빠지지 않게 오류를 낸다.
 */
export function parseOpenjdkAdvisory(html: string, date: string): OpenjdkEntry[] {
	const table = /<h2 id="risk-matrix">[\s\S]*?<table[\s\S]*?<\/table>/.exec(html)?.[0];
	if (!table) throw new Error(`${date}: OpenJDK 공지에 표가 없다`);
	const bounds = readBounds(html);
	const rows = [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(([, row]) =>
		[...row.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(([, cell]) => text(cell))
	);
	const header = rows.find(([first]) => first === 'CVE ID');
	if (!header) throw new Error(`${date}: OpenJDK 공지의 표에 제목 줄이 없다`);
	const [, , scoring, ...lines] = header;
	// 옛 공지는 `CVSSv3`, 2020년 7월부터는 `CVSSv3.1`이다.
	const cvssVersion = /CVSSv(\d\.\d)/.exec(scoring)?.[1] ?? '3.0';
	return rows
		.filter(([id]) => /^CVE-\d{4}-\d+$/.test(id ?? ''))
		.map(([id, , scored, ...marks]) => {
			const [score, short = ''] = scored.split(' ');
			const vector = expandVector(short, cvssVersion);
			return {
				id,
				date,
				...(vector ? { cvss: { score: Number(score), version: cvssVersion, vector } } : {}),
				affected: lines
					.filter((_, index) => marks[index])
					.map((line) => ({ line, lastAffected: bounds.get(line) }))
			};
		});
}

/**
 * 공지에 적힌 상한 이하이거나, 공지보다 먼저 나온 버전은 영향받는다. 한쪽만으로는 틀린다.
 * - 상한만 보면 분기 사이에 나온 버전이 빠진다. 2022-04-19 공지의 상한은 11.0.14인데
 *   2월에 나온 11.0.14.1도 고쳐지지 않은 버전이다.
 * - 날짜만 보면 공지 뒤에 나왔지만 고쳐지지 않은 버전이 빠진다. 17.0.21은 2026-10-22에 나왔지만
 *   하루 전 공지가 해당한다고 적었다.
 * 상한이 빠진 계열은 날짜로만 본다.
 */
export function isOpenjdkAffected(
	release: { version: string; released: string },
	entry: OpenjdkEntry
): boolean {
	const series = entry.affected.find(({ line }) => line === jdkScheme.line(release.version));
	if (!series) return false;
	if (release.released < entry.date) return true;
	return (
		series.lastAffected !== undefined &&
		compareWithoutBuild(release.version, series.lastAffected) <= 0
	);
}
