import { compareWithoutBuild, jdkScheme } from '#lib/versions/jdk.ts';
import { fetchRecord, type CveContainer } from './cve-list.ts';
import { searchNvd } from './nvd.ts';

/**
 * Oracle이 낸 Java SE의 CVE 기록. OpenJDK 공지로 만든 표를 대조하는 데만 쓴다.
 * 번호도 공지가 아니라 NVD에서 Oracle이 낸 것을 찾으므로, 표에 빠진 번호도 드러난다.
 */

/** OpenJDK 공지가 시작된 날. 표에는 그 전의 취약점이 없다. */
const FIRST_ADVISORY = '2019-04-16';

/**
 * Oracle의 배포판에만 든 구성 요소. OpenJDK 소스에 없어서 공지에도 없다.
 * 설치 프로그램, 브라우저 플러그인과 Web Start, JavaFX, Windows용 DLL이다.
 */
const ORACLE_ONLY =
	/component: (?:Deployment|Install|Installation|Java plugin|JavaFX|Windows DLL)\)/;

const JAVA_SE = /^(?:Java|(?:Oracle )?Java SE(?: JDK and JRE)?)$/;

/**
 * Oracle JDK 8의 번호를 OpenJDK의 번호로 바꾼다. 2019년 7월부터 같은 회차의 수정본이 Oracle은 8u431,
 * OpenJDK는 8u432처럼 1 차이로 나온다. 짝수(8u202, 8u212)는 둘이 같은 번호를 쓴 회차다.
 * 2026년 11월에는 `8u511b33`처럼 빌드를 줄표 없이 붙여 적었다. OpenJDK의 빌드와 무관하므로 뗀다.
 */
function toOpenjdkVersion(oracleVersion: string): string | undefined {
	const update = /^8u(\d+)(?:-?b\d+)?$/.exec(oracleVersion)?.[1];
	if (!update) return jdkScheme.normalize(oracleVersion);
	return `8u${Number(update) + (Number(update) % 2)}`;
}

/**
 * 기록에서 계열마다 해당하는 마지막 버전을 읽는다. 옛 기록은 `Java SE: 7u271`, `8u261`,
 * `15; Java SE Embedded: 8u261`처럼 제품 이름을 버전 칸에 섞어 적고, 이름은 다음 이름이 나올 때까지 이어진다.
 * GraalVM과 Embedded, OpenJDK에 없는 Oracle JDK 8의 성능판(`8u431-perf`)은 뺀다.
 */
export function readOracleBounds(cna: CveContainer): Record<string, string> {
	const bounds: Record<string, string> = {};
	if (cna.descriptions?.some((description) => ORACLE_ONLY.test(description.value))) return bounds;
	for (const entry of cna.affected ?? []) {
		let product = entry.product?.trim() ?? '';
		for (const part of (entry.versions ?? []).flatMap(({ version }) => version?.split(/[,;]/) ?? [])) {
			const [, label, raw] = /^(?:(.*):)?(.*)$/s.exec(part) ?? [];
			if (label !== undefined) product = label.trim();
			const version = toOpenjdkVersion(raw?.trim() ?? '');
			if (!version || !JAVA_SE.test(product)) continue;
			const line = jdkScheme.line(version);
			if (!bounds[line] || compareWithoutBuild(version, bounds[line]) > 0) bounds[line] = version;
		}
	}
	return bounds;
}

export type OracleJavaCve = { id: string; bounds: Record<string, string> };

let loading: Promise<OracleJavaCve[]> | undefined;

export function loadOracleJava(): Promise<OracleJavaCve[]> {
	loading ??= (async () => {
		const ids = await searchNvd(
			{ sourceIdentifier: 'secalert_us@oracle.com', keywordSearch: 'Java SE' },
			(cve) => cve.id
		);
		const found = await Promise.all(
			ids
				.filter((id) => Number(id.split('-')[1]) >= 2019)
				.map(async (id) => {
					const record = await fetchRecord(id);
					if (!record || (record.cveMetadata.datePublished ?? '') < FIRST_ADVISORY) return undefined;
					return { id, bounds: readOracleBounds(record.containers.cna) };
				})
		);
		return found.filter((cve) => cve !== undefined);
	})();
	return loading;
}
