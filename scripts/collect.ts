/**
 * 대상 패키지를 수집해 static/data에 패키지별 JSON과 목록(index.json)을 쓴다.
 *   node scripts/collect.ts                 전부
 *   node scripts/collect.ts --only npm/next  일부만(쉼표로 여러 개)
 * 한 패키지가 실패하면 그 패키지만 기존 파일을 그대로 둔다.
 * 설정에서 excluded로 표시한 대상은 목록에 넣지 않는다. --only로 이름을 대면 검증용 파일만 만든다.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { BrandIconData, PackageData, PackageSummary, SiteIndex } from '#lib/data/types.ts';
import { FEED_RECORDS_FILE, updateRecords, type FeedRecords } from '#lib/feed/records.ts';
import { readLockstep } from '#lib/server/site-index.ts';
import { buildCatalog } from '#lib/server/stack-catalog.ts';
import { findDuplicateSlugs, findFileLikeSlugs, slugOf, targets, type Target } from '../seto.config.ts';
import { createOsvAsk, updateBomChecks } from './collect/bom-checks.ts';
import { updateBoms } from './collect/bom-files.ts';
import { buildPackage, described, enrich, type SharedSources } from './collect/build-package.ts';
import { loadCweNames } from './collect/cwe.ts';
import { ECOSYSTEMS } from './collect/ecosystems/index.ts';
import { loadPom } from './collect/ecosystems/maven.ts';
import { loadEpss } from './collect/epss.ts';
import { findIcon } from './collect/icons.ts';
import { loadKev } from './collect/kev.ts';
import { createBomResolver } from './collect/maven-bom.ts';
import { buildTranslatedFiles } from './translate/build.ts';

const DATA_DIR = path.join(import.meta.dirname, '../static/data');
const INDEX_FILE = path.join(DATA_DIR, 'index.json');
const FEED_FILE = path.join(DATA_DIR, FEED_RECORDS_FILE);

const keyOf = (item: { ecosystem: string; slug?: string; name: string }) =>
	`${item.ecosystem}/${item.slug ?? item.name}`;

async function readIndex(): Promise<SiteIndex> {
	try {
		return JSON.parse(await readFile(INDEX_FILE, 'utf8')) as SiteIndex;
	} catch {
		return { packages: [], icons: {} };
	}
}

async function readPackage(file: string): Promise<PackageData | undefined> {
	try {
		return JSON.parse(await readFile(file, 'utf8')) as PackageData;
	} catch {
		return undefined;
	}
}

function parseOnly(argv: string[]): Set<string> | undefined {
	const at = argv.indexOf('--only');
	return at < 0 ? undefined : new Set(argv[at + 1]?.split(',') ?? []);
}

async function collect(target: Target, sources: SharedSources) {
	const ecosystem = ECOSYSTEMS[target.ecosystem];
	if (!ecosystem) throw new Error(`${target.ecosystem} 수집 모듈이 없다`);
	const file = path.join(DATA_DIR, `${keyOf(target)}.json`);
	const previous = await readPackage(file);
	const built = await buildPackage(target, ecosystem, sources, previous);
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, JSON.stringify(built.data));
	const { slug } = built.summary;
	feedRecords[slug] = updateRecords(
		previous?.vulnerabilities,
		feedRecords[slug] ?? {},
		built.data.vulnerabilities,
		startedAt
	);
	if (target.bom) await collectBoms(target.bom, built.data);
	return built.summary;
}

const bomWarning = (slug: string) => (text: string) =>
	console.warn(`::warning::${slug} BOM: ${text}`);

/** 새로 나온 정식 버전의 BOM만 받아 푼다. 실패해도 지난 결과를 그대로 두고 알리기만 한다. */
async function collectBoms(bom: string, { slug, versions }: PackageData) {
	const [group, artifact] = bom.split(':');
	const warn = bomWarning(slug);
	const resolve = createBomResolver(loadPom);
	const stable = versions.filter(({ prerelease }) => !prerelease).map(({ version }) => version);
	try {
		const { added, failed, incomplete } = await updateBoms(
			path.join(DATA_DIR, 'boms', slug),
			stable,
			async (version) => {
				const { managed, unresolved } = await resolve({ group, artifact, version });
				// 본체의 모듈은 의존성이 아니다. 버전은 본체와 같다.
				for (const name of [...managed.keys()]) if (name.startsWith(`${group}:`)) managed.delete(name);
				return { managed, unresolved };
			}
		);
		console.log(`${slug} BOM: 새 버전 ${added.length}개`);
		for (const [version, reason] of failed) warn(`${version}을 받지 못했다. ${reason}`);
		for (const [version, count] of incomplete) warn(`${version}에서 의존성 ${count}개의 버전을 풀지 못해 뺐다`);
	} catch (error) {
		warn(error instanceof Error ? error.message : String(error));
	}
}

/**
 * BOM에 나온 것 가운데 등록되지 않은 아티팩트를 OSV에서 확인한다. 무엇이 등록됐는지는 다른 대상의 수집이
 * 모두 끝나야 알 수 있다. 빌드가 만드는 이름표(stack.json)와 같은 자료로 나눈다.
 */
async function checkBoms(slugs: string[], packages: PackageSummary[], sources: SharedSources) {
	const catalog = buildCatalog(targets, packages, {}, await readLockstep(packages));
	const ask = await createOsvAsk();
	for (const slug of slugs) {
		const warn = bomWarning(slug);
		const started = Date.now();
		try {
			const { checked, kept, failed } = await updateBomChecks(
				path.join(DATA_DIR, 'boms', slug),
				catalog,
				(found) => ({ ...enrich(found, sources), epss: sources.epss.get(found.id) }),
				ask
			);
			const seconds = Math.round((Date.now() - started) / 1000);
			console.log(`${slug} BOM: 의존성 버전 ${checked}개를 OSV에서 확인(${seconds}초)`);
			if (kept) warn(`답을 받지 못한 의존성 버전 ${kept}개는 지난 결과를 유지했다`);
			if (failed) warn(`의존성 버전 ${failed}개는 확인하지 못했다`);
		} catch (error) {
			warn(error instanceof Error ? error.message : String(error));
		}
	}
}

/**
 * 다시 수집하지 않은 대상의 지난 요약. 이름, 역할, 언어, 아이콘은 지금 설정을 따른다.
 * 일부만 수집해도(`--only`) 설정에서 바꾼 분류와 화면 이름이 목록에 반영된다.
 */
function reused(summary: PackageSummary | undefined, target: Target): PackageSummary | undefined {
	if (!summary) return undefined;
	// 새로 수집했을 때와 같은 순서로 적어, 일부만 수집해도 목록 파일의 줄이 달라지지 않게 한다.
	const {
		ecosystem,
		slug,
		name: _name,
		role: _role,
		language: _language,
		icon: _icon,
		packages: _packages,
		bom: _bom,
		...rest
	} = summary;
	return { ecosystem, slug, ...described(target), ...rest };
}

const duplicates = findDuplicateSlugs(targets);
if (duplicates.length) throw new Error(`주소 이름이 겹친다: ${duplicates.join(', ')}`);
const fileLike = findFileLikeSlugs(targets);
if (fileLike.length) throw new Error(`주소 이름이 파일처럼 보인다: ${fileLike.join(', ')}`);

const only = parseOnly(process.argv);
/** 새로 나타난 취약점에 적는 시각. 한 번의 수집에서 나온 것은 모두 같다. */
const startedAt = new Date().toISOString();
const feedRecords = JSON.parse(await readFile(FEED_FILE, 'utf8')) as FeedRecords;
const previous = new Map((await readIndex()).packages.map((summary) => [keyOf(summary), summary]));
const [epss, kev, cweNames] = await Promise.all([loadEpss(), loadKev(), loadCweNames()]);
const sources: SharedSources = { epss, kev, cweNames };

const failures: string[] = [];
const results = await Promise.all(
	targets.map(async (target): Promise<PackageSummary | undefined> => {
		const key = keyOf(target);
		if (target.excluded) {
			if (only?.has(key)) await collect(target, sources);
			else await rm(path.join(DATA_DIR, `${key}.json`), { force: true });
			return undefined;
		}
		if (only && !only.has(key)) return reused(previous.get(key), target);
		try {
			const summary = await collect(target, sources);
			console.log(`${key}: 버전 ${summary.stableCount + summary.prereleaseCount}개, 취약점 ${summary.total}건`);
			return summary;
		} catch (error) {
			failures.push(`${key}: ${error instanceof Error ? error.message : String(error)}`);
			return reused(previous.get(key), target);
		}
	})
);

const packages = results.filter((summary) => summary !== undefined);
const icons: Record<string, BrandIconData> = {};
for (const { icon } of packages) {
	if (!icon || icons[icon]) continue;
	const found = findIcon(icon);
	if (found) icons[icon] = found;
	else console.warn(`simple-icons에 ${icon}이 없다. SETO 로고로 표시한다.`);
}
await mkdir(DATA_DIR, { recursive: true });
await writeFile(
	INDEX_FILE,
	JSON.stringify({ updatedAt: new Date().toISOString(), packages, icons } satisfies SiteIndex)
);

// 공개 대상의 기록만, 목록 순서대로 남긴다.
await writeFile(
	FEED_FILE,
	JSON.stringify(
		Object.fromEntries(
			packages
				.map(({ slug }) => [slug, feedRecords[slug] ?? {}] as const)
				.filter(([, records]) => Object.keys(records).length)
		)
	)
);

// 새 취약점은 옛 버전의 의존성에도 생기므로 매번 전부 다시 묻는다.
const withBom = targets.filter((target) => target.bom && (!only || only.has(keyOf(target))));
if (withBom.length) await checkBoms(withBom.map(slugOf), packages, sources);

// 원문이 바뀐 항목의 옛 번역이 화면에 남지 않게, 화면용 번역 파일을 지금 데이터에 맞춰 다시 만든다.
for (const { language, translated, total } of await buildTranslatedFiles()) {
	console.log(`번역 ${language}: ${translated}/${total}건`);
}

if (failures.length) {
	console.error(`실패 ${failures.length}건. 기존 데이터를 유지했다.\n${failures.join('\n')}`);
	process.exitCode = 1;
}
