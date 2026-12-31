/**
 * 수집한 표가 출처의 답과 같은지 확인한다. 패키지마다 버전 3개(최신 정식, 취약점이 가장 많은 버전, 가운데 버전)를
 * 골라 출처에 버전을 지정해 묻고, 표의 취약점 집합과 비교한다.
 *   node scripts/verify.ts [--only npm/next,...]
 * 어긋난 패키지는 .cache/verify/mismatched.txt 에 `--only`에 그대로 넣을 수 있게 적는다.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { PackageData, VersionEntry, Vulnerability } from '#lib/data/types.ts';
import { inInterval, isAffected } from '#lib/judge/affected.ts';
import { isConfirmedFixed } from '#lib/judge/confirmed-fix.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import { targets } from '../seto.config.ts';
import { isPublishedCve } from './collect/cve-list.ts';
import { ECOSYSTEMS } from './collect/ecosystems/index.ts';
import { listWithFamily } from './collect/family.ts';

const DATA_DIR = path.join(import.meta.dirname, '../static/data');
const MISMATCHED_FILE = path.join(import.meta.dirname, '../.cache/verify/mismatched.txt');

/**
 * 데이터베이스·서버는 제조사가 지원이 끝난 계열을 공지에 적지 않는다.
 * 그래서 가장 새로운 세 계열에서 최신 버전, 다음 계열의 첫 버전, 그다음 계열의 가운데 버전을 고른다.
 */
function pickSupportedVersions(data: PackageData): VersionEntry[] {
	// 지원이 끝난 계열은 제조사가 평가하지 않아 공지와 맞춰 볼 수 없다. 화면에도 지원 종료로 표시한다.
	const supported = data.versions.filter((entry) => !entry.eol);
	const lines = [...new Set(supported.map((entry) => entry.line))];
	const inLine = (line: string) => supported.filter((entry) => entry.line === line);
	const [second, third] = [inLine(lines[1] ?? ''), inLine(lines[2] ?? '')];
	return [supported[0], second.at(-1), third[Math.floor(third.length / 2)]].filter(
		(entry) => entry !== undefined
	);
}

function pickVersions(data: PackageData): VersionEntry[] {
	if (data.ecosystem === 'db') {
		// Rust처럼 지원 계열이 하나뿐이고 대조 출처가 옛 버전도 적는 제품은 전부 확인한다.
		const all = targets.some((target) => target.name === data.name && target.db?.verifyAllVersions);
		return all ? data.versions : pickSupportedVersions(data);
	}
	const stable = data.versions.filter((entry) => !entry.prerelease);
	if (!stable.length) return [];
	const mostAffected = stable.reduce((top, entry) =>
		entry.vulns.length > top.vulns.length ? entry : top
	);
	const candidates = [
		stable[0],
		mostAffected,
		stable[Math.floor(stable.length / 2)],
		stable[Math.floor(stable.length / 4)],
		stable[stable.length - 1]
	];
	return [...new Set(candidates)].slice(0, 3);
}

/**
 * GitHub은 고쳐지지 않은 취약점에 "여기까지 영향받는다"는 상한을 따로 적는다(last_known_affected_version_range).
 * OSV의 버전 조회는 이 값을 보지 않아서 상한 위 버전도 해당한다고 답한다. 표는 상한을 따르므로 이 차이는 예외로 센다.
 */
function isAboveKnownUpperBound(
	version: string,
	vulnerability: Vulnerability | undefined,
	scheme: VersionScheme
): boolean {
	const normalized = scheme.normalize(version);
	if (!normalized || !vulnerability) return false;
	return vulnerability.intervals.some(
		({ introduced, before, lastAffected }) =>
			(before !== undefined || lastAffected !== undefined) &&
			inInterval(normalized, { introduced }, scheme)
	);
}

/** 출처의 범위에는 없고 제조사 공지에서 더한 범위로만 걸리는 버전인지. 출처에 물어도 나오지 않는다. */
function onlyByVendor(version: string, vulnerability: Vulnerability, scheme: VersionScheme): boolean {
	const normalized = scheme.normalize(version);
	if (!normalized || !vulnerability.widened) return false;
	const added = new Set(vulnerability.widened.map((interval) => JSON.stringify(interval)));
	const intervals = vulnerability.intervals.filter(
		(interval) => !added.has(JSON.stringify(interval))
	);
	return !isAffected(normalized, { intervals, exact: vulnerability.exact ?? [] }, scheme);
}

const at = process.argv.indexOf('--only');
const only = at < 0 ? undefined : new Set(process.argv[at + 1]?.split(','));
let mismatches = 0;
let exceptions = 0;
let checked = 0;
let skipped = 0;
let unreviewed = 0;
let relatedChecked = 0;
let relatedMismatches = 0;
let relatedExceptions = 0;
const mismatched = new Set<string>();

// 중간에 멈추면 지난 목록이 남아 엉뚱한 패키지를 다시 수집하게 된다.
await rm(MISMATCHED_FILE, { force: true });

for (const target of targets) {
	const key = `${target.ecosystem}/${target.slug ?? target.name}`;
	if (only ? !only.has(key) : target.excluded) continue;
	const ecosystem = ECOSYSTEMS[target.ecosystem];
	if (!ecosystem) continue;
	const data = JSON.parse(await readFile(path.join(DATA_DIR, `${key}.json`), 'utf8')) as PackageData;
	// 제조사 사이트가 답하지 않으면 수집도 멈춰 기존 데이터가 남는다. 그 제품만 건너뛰어 나머지의 갱신을 막지 않는다.
	if (target.db?.statements) {
		try {
			await ecosystem.queryAffectedIds(target.name, data.versions[0].version);
		} catch (error) {
			skipped++;
			console.log(`::warning::${key}: 제조사 자료를 읽지 못해 대조하지 않았습니다 (${error})`);
			continue;
		}
	}
	const indexOfId = new Map<string, number>();
	data.vulnerabilities.forEach((vulnerability, index) => {
		for (const id of [vulnerability.id, vulnerability.sourceId, ...vulnerability.aliases]) {
			indexOfId.set(id, index);
		}
	});

	// 같이 설치되는 패키지의 취약점도 표에 합쳤으므로, 그 버전에 정해진 패키지 버전으로도 묻는다.
	const pinnedOf = new Map(
		data.bundled
			? (await listWithFamily(target.name, target.family ?? [], ecosystem)).releases.map((release) => [
					release.version,
					release.pinned ?? {}
				])
			: []
	);
	const askSource = async (version: string): Promise<string[]> => {
		const own = await ecosystem.queryAffectedIds(target.name, version);
		const pinned = pinnedOf.get(version) ?? {};
		const bundled = await Promise.all(
			(data.bundled ?? [])
				.filter((name) => pinned[name])
				.map((name) => ecosystem.queryAffectedIds(name, pinned[name]))
		);
		// 같은 취약점이 두 패키지에 있으면 번호가 겹친다. 표에서 하나로 세므로 한 번만 센다.
		const shown = (id: string) => data.vulnerabilities[indexOfId.get(id) ?? -1]?.id ?? id;
		return [...new Set([...own, ...bundled.flat()].map(shown))];
	};

	for (const entry of pickVersions(data)) {
		const sourceIds = await askSource(entry.version);
		const fromSource = new Set(sourceIds.map((id) => indexOfId.get(id)));
		const inTable = new Set(entry.vulns);
		const notInTable = sourceIds.filter((id) => !inTable.has(indexOfId.get(id) ?? -1));
		const expected = notInTable.filter((id) => {
			const vulnerability = data.vulnerabilities[indexOfId.get(id) ?? -1];
			const scheme = ecosystem.scheme(target.name);
			return (
				// 제조사 자료로 넓히는 제품의 상한은 제조사가 적은 것이라 예외로 둘 까닭이 없다.
				(!target.db?.statements && isAboveKnownUpperBound(entry.version, vulnerability, scheme)) ||
				isConfirmedFixed(entry.version, vulnerability, target.github?.confirmedFixes ?? [], scheme)
			);
		});
		// 제조사 공지에는 있지만 CVE 공식 기록이 아직 공개되지 않은 취약점은 표에 넣을 수 없다. 예외로 센다.
		// .NET의 릴리스 메타데이터는 SDK와 NuGet 패키지만의 CVE도 섞어 적는다. 이것도 예외로 센다.
		if (target.ecosystem === 'db') {
			for (const id of notInTable.filter((candidate) => !expected.includes(candidate))) {
				const outside = () => ecosystem.outOfScope?.(target.name, id, entry.version);
				if (!(await isPublishedCve(id)) || (await outside())) expected.push(id);
			}
		}
		const missing = notInTable.filter((id) => !expected.includes(id));
		// Go의 vN.x.y+incompatible은 기본 경로에 올라간 버전이다. OSV는 기본 경로의 범위만 보지만,
		// 같은 번호의 /vN 경로 범위가 적용되는 게 실제 코드와 맞다(chi v4.0.4+incompatible). 이 차이는 예외로 센다.
		// 그 메이저의 /vN 경로가 실제로 있을 때만이다. docker처럼 /vN 경로가 없으면 예외가 아니다.
		const incompatible =
			target.ecosystem === 'go' &&
			entry.version.includes('+incompatible') &&
			data.versions.some(
				(other) => other.line === entry.line && !other.version.includes('+incompatible')
			);
		// 출처가 아직 검토하지 않아 CVE 기록에서 보충한 취약점은 출처에 물어도 나오지 않는다. 대조하지 않는다.
		// 제조사 공지에서 넓힌 범위로만 걸리는 버전도 같다.
		const supplemented = entry.vulns.filter((index) => {
			const vulnerability = data.vulnerabilities[index];
			const owner = vulnerability.package;
			const version = owner ? pinnedOf.get(entry.version)?.[owner] : entry.version;
			return (
				vulnerability.unreviewed ||
				onlyByVendor(version ?? '', vulnerability, ecosystem.scheme(owner ?? target.name))
			);
		});
		unreviewed += supplemented.length;
		const extraAll = entry.vulns
			.filter((index) => !fromSource.has(index) && !supplemented.includes(index))
			.map((index) => data.vulnerabilities[index].id);
		// 공지 목록이 CVE 공개보다 늦게 채워지는 제품에서, 목록에 아직 없는 번호는 대조할 수 없다. 예외로 센다.
		// 제조사 자료로 넓히기만 하는 제품에서 표에만 있는 번호는 CVE 기록이 더 넓은 것이다. 이것도 예외로 센다.
		const known = await ecosystem.knownIds?.(target.name);
		const unlisted = target.db?.statements
			? extraAll
			: known
				? extraAll.filter((id) => !known.has(id))
				: [];
		const extra = incompatible ? [] : extraAll.filter((id) => !unlisted.includes(id));
		expected.push(...(incompatible ? extraAll : unlisted));
		checked++;
		if (missing.length || extra.length) {
			mismatches++;
			mismatched.add(key);
			console.log(`불일치 ${key} ${entry.version}: 표에 없음 [${missing}] 표에만 있음 [${extra}]`);
		} else if (expected.length) {
			exceptions++;
			console.log(
				`예외 ${key} ${entry.version}: 알려진 상한, 설정에 적은 수정 버전, Go 경로 차이, 공개 전 CVE 기록, 대상이 아닌 번호, 공지 목록에 아직 없음 또는 공지보다 넓은 CVE 기록 [${expected}]`
			);
		} else {
			console.log(`일치 ${key} ${entry.version}: ${entry.vulns.length}건`);
		}
	}

	// 함께 배포되는 관련 패키지: 같은 버전들로 출처에 묻고 표의 관련 패키지 칸과 비교한다.
	for (const pkg of data.related.filter((related) => related.lockstep)) {
		const scheme = ecosystem.scheme(pkg.name);
		const published = new Set(
			(await ecosystem.listReleases(pkg.name)).releases
				.map((release) => scheme.normalize(release.version))
				.filter((version) => version !== undefined)
		);
		const relatedIndex = new Map<string, number>();
		pkg.vulnerabilities.forEach((vulnerability, index) => {
			for (const id of [vulnerability.id, vulnerability.sourceId, ...vulnerability.aliases]) {
				relatedIndex.set(id, index);
			}
		});
		for (const entry of pickVersions(data)) {
			const normalized = scheme.normalize(entry.version);
			if (!normalized || !published.has(normalized)) continue;
			const sourceIds = await ecosystem.queryAffectedIds(pkg.name, entry.version);
			const fromSource = new Set(sourceIds.map((id) => relatedIndex.get(id) ?? -1));
			const inTable = new Set(entry.related?.[pkg.name] ?? []);
			const notInTable = sourceIds.filter((id) => !inTable.has(relatedIndex.get(id) ?? -1));
			const expected = notInTable.filter((id) =>
				isAboveKnownUpperBound(
					entry.version,
					pkg.vulnerabilities[relatedIndex.get(id) ?? -1],
					scheme
				)
			);
			const missing = notInTable.filter((id) => !expected.includes(id));
			const supplemented = [...inTable].filter(
				(index) =>
					pkg.vulnerabilities[index].unreviewed ||
					onlyByVendor(entry.version, pkg.vulnerabilities[index], scheme)
			);
			unreviewed += supplemented.length;
			const extra = [...inTable].filter(
				(index) => !fromSource.has(index) && !supplemented.includes(index)
			);
			relatedChecked++;
			if (expected.length) relatedExceptions++;
			if (missing.length || extra.length) {
				relatedMismatches++;
				mismatched.add(key);
				console.log(
					`불일치 ${key} ${entry.version} 관련 ${pkg.name}: 표에 없음 [${missing}] 표에만 있음 [${extra.map((index) => pkg.vulnerabilities[index].id)}]`
				);
			}
		}
	}
}

console.log(`버전 ${checked}개 확인, 불일치 ${mismatches}개, 알려진 상한 예외 ${exceptions}개`);
console.log(
	`함께 배포되는 관련 패키지 ${relatedChecked}건 확인, 불일치 ${relatedMismatches}건, 알려진 상한 예외 ${relatedExceptions}건`
);
if (skipped) console.log(`제조사 자료를 읽지 못해 대조하지 않은 제품 ${skipped}개`);
if (unreviewed) console.log(`출처에 없어 대조하지 않은 취약점 ${unreviewed}건(CVE 기록과 제조사 공지에서 보충)`);
if (mismatched.size) {
	await mkdir(path.dirname(MISMATCHED_FILE), { recursive: true });
	await writeFile(MISMATCHED_FILE, [...mismatched].join(','));
	process.exitCode = 1;
}
