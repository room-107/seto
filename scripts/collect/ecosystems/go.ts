import semver from 'semver';
import {
	covers,
	incompatibleOnly,
	restrict,
	strandedIn,
	type Bounds
} from '#lib/judge/module-bounds.ts';
import type { Lifecycle } from '#lib/judge/lifecycle.ts';
import { mergeSameVulnerabilities } from '#lib/judge/same-vulnerability.ts';
import { dottedScheme } from '#lib/versions/dotted.ts';
import { npmScheme } from '#lib/versions/npm.ts';
import { releaseScheme } from '#lib/versions/release.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import { osvBacked, type Ecosystem, type Release } from '../ecosystem.ts';
import { withGithubProducts } from '../github-product.ts';
import { retractedBy } from '../go-retract.ts';
import { HttpError, request, requestJson } from '../http.ts';

/**
 * Go 모듈은 메이저 2부터 경로가 달라진다(github.com/labstack/echo, .../echo/v4, .../echo/v5).
 * 설정에는 기본 경로만 적고, 여기서 뒤따르는 경로를 찾아 한 패키지로 합친다.
 * 버전은 v가 붙은 시맨틱 버전이라 npm과 같은 규칙으로 비교한다.
 */

const MAX_MAJOR = 9;
const PROXY = 'https://proxy.golang.org';

const escapePath = (module: string) => module.replace(/[A-Z]/g, (letter) => `!${letter.toLowerCase()}`);

/** 프록시가 내주지 않는 응답. 403은 프록시가 막은 버전이다(악성 코드가 들어갔던 trivy v0.69.4). */
const MISSING = [403, 404, 410];

/** 프록시에 없는 모듈이나 태그는 undefined다. */
async function orMissing<T>(task: () => Promise<T>): Promise<T | undefined> {
	try {
		return await task();
	} catch (error) {
		if (error instanceof HttpError && MISSING.includes(error.status)) return undefined;
		throw error;
	}
}

const tagLists = new Map<string, Promise<string[]>>();
const MAJOR_PATH = /\/v[2-9]$/;

/**
 * /vN 경로가 있는지는 deps.dev에 먼저 묻는다. 모듈 프록시는 없는 경로를 물으면 원본 저장소까지
 * 찾아가느라 30초 넘게 걸리고(k8s.io/kubernetes/v3, tailscale.com/v5), 그동안 다른 요청이 밀린다.
 * deps.dev가 답하지 못하면 모른다고 보고 프록시에 그대로 묻는다.
 */
async function mayExist(module: string): Promise<boolean> {
	if (!MAJOR_PATH.test(module)) return true;
	try {
		await request(`https://api.deps.dev/v3/systems/go/packages/${encodeURIComponent(module)}`);
		return true;
	} catch (error) {
		return !(error instanceof HttpError && error.status === 404);
	}
}

function listTags(module: string): Promise<string[]> {
	let tags = tagLists.get(module);
	if (!tags) {
		tags = mayExist(module)
			.then((exists) =>
				exists
					? orMissing(async () => (await request(`${PROXY}/${escapePath(module)}/@v/list`)).text())
					: undefined
			)
			.then((body) => body?.split('\n').filter(Boolean) ?? []);
		tagLists.set(module, tags);
	}
	return tags;
}

const modulesOf = (name: string) => [
	name,
	...Array.from({ length: MAX_MAJOR - 1 }, (_, index) => `${name}/v${index + 2}`)
];

/** 그 버전이 속한 모듈 경로. v2 이상이라도 +incompatible이면 기본 경로다. */
function moduleOf(name: string, version: string): string {
	const major = semver.major(version, { loose: true });
	return major >= 2 && !version.includes('+incompatible') ? `${name}/v${major}` : name;
}

/**
 * 모듈 경로마다 맡는 버전. /vN 경로는 N 메이저만 맡는다.
 * 기본 경로는 나머지 전부다. v2 이상이라도 +incompatible로 올린 버전은 기본 경로에 있다(docker v20.10.12+incompatible).
 */
async function moduleBounds(name: string): Promise<Map<string, Bounds>> {
	const modules = modulesOf(name);
	const tags = await Promise.all(modules.map(listTags));
	const majors = modules
		.map((_, index) => index + 1)
		.filter((major, index) => major >= 2 && tags[index].length > 0);
	const own = (major: number): [string, string] => [`${major}.0.0`, `${major + 1}.0.0`];
	const bounds = new Map<string, Bounds>([[name, { exclude: majors.map(own) }]]);
	for (const major of majors) {
		const [from, before] = own(major);
		bounds.set(`${name}/v${major}`, { from, before, exclude: [] });
	}
	return bounds;
}

const INCOMPATIBLE = '+incompatible';

/** 모듈의 가장 높은 정식 태그가 거둬들인 버전인지 묻는 함수. */
async function retractionsOf(module: string, tags: string[]): Promise<(tag: string) => boolean> {
	const highest = tags
		.filter((tag) => !tag.includes(INCOMPATIBLE) && npmScheme.normalize(tag))
		.filter((tag) => !npmScheme.isPrerelease(tag))
		.reduce<string | undefined>(
			(top, tag) => (top && npmScheme.compare(top, tag) >= 0 ? top : tag),
			undefined
		);
	const goMod = highest
		? await orMissing(async () =>
				(await request(`${PROXY}/${escapePath(module)}/@v/${highest}.mod`)).text()
			)
		: undefined;
	return retractedBy(goMod ?? '');
}

const releaseLists = new Map<string, Promise<Release[]>>();

/**
 * 모듈의 버전 목록. 기본 경로와 /vN 경로의 태그를 합친다. 프록시가 날짜를 주지 않는 태그는
 * 받을 수 없는 버전이라 뺀다(/v3 목록에는 있지만 go.mod가 없던 archiver v3.1.0).
 * 같은 번호가 /vN 경로와 기본 경로(+incompatible)에 둘 다 있으면 /vN 경로의 것을 쓴다(chi v4.0.4).
 */
function moduleReleases(name: string): Promise<Release[]> {
	let list = releaseLists.get(name);
	if (!list) {
		list = Promise.all(
			modulesOf(name).map(async (module) => {
				const tags = await listTags(module);
				const retracted = await retractionsOf(module, tags);
				return Promise.all(
					tags.map(async (tag) => {
						const info = await orMissing(() =>
							requestJson<{ Time: string }>(`${PROXY}/${escapePath(module)}/@v/${tag}.info`)
						);
						return info
							? {
									version: tag,
									released: info.Time.slice(0, 10),
									...(retracted(tag) ? { withdrawn: true as const } : {})
								}
							: undefined;
					})
				);
			})
		).then((perModule) => {
			const releases = perModule.flat().filter((release) => release !== undefined);
			const versions = releases.map((release) => release.version);
			const kept = new Set(
				incompatibleOnly(
					versions,
					versions.filter((version) => !version.includes(INCOMPATIBLE))
				)
			);
			return releases.filter(
				(release) => !release.version.includes(INCOMPATIBLE) || kept.has(release.version)
			);
		});
		releaseLists.set(name, list);
	}
	return list;
}

/** 기본 경로에 +incompatible로만 올라온 버전. /vN 경로가 맡는 메이저 안에 있어도 기본 경로의 기록이 해당한다. */
async function strandedVersions(name: string): Promise<string[]> {
	return (await moduleReleases(name))
		.filter((release) => release.version.includes(INCOMPATIBLE))
		.map((release) => npmScheme.normalize(release.version))
		.filter((version) => version !== undefined);
}

const osv = osvBacked('Go', npmScheme);

/**
 * Go 자체. 취약점 목록에는 표준 라이브러리(stdlib)와 도구(toolchain)로 나뉘어 있고 둘 다 Go 릴리스 번호를 쓴다.
 * 모듈 프록시에 없어서 릴리스 목록은 따로 받고, 계열은 1.27처럼 두 자리다.
 * 범위의 경계는 `1.16.0-0`(1.16의 시험판부터), `1.21.0-rc.4`처럼 시험판으로 적히기도 한다.
 * 표에는 정식 버전만 있으므로 붙임표 뒤를 떼고 읽는다. 1.21.0-0 이상 1.21.0-rc.4 미만은 정식 버전이 없는 빈 범위가 된다.
 */
const RUNTIME_PACKAGES = ['stdlib', 'toolchain'];
const dotted = dottedScheme();
const runtimeScheme: VersionScheme = {
	...dotted,
	normalize: (version) => dotted.normalize(version.trim().replace(/-.*$/, ''))
};
const runtimeOsv = osvBacked('Go', runtimeScheme);
const isRuntime = (name: string) => RUNTIME_PACKAGES.includes(name);

type RuntimeReleases = { versions: Record<string, { name: string; date: string }> };

async function listRuntimeReleases(name: string) {
	const data = await requestJson<RuntimeReleases>(
		'https://raw.githubusercontent.com/endoflife-date/release-data/main/releases/go.json'
	);
	return {
		releases: Object.values(data.versions).map((version) => ({
			version: version.name,
			released: version.date,
			// Go를 설치하면 같은 번호의 도구가 같이 온다. 도구의 취약점을 본체에 합친다.
			...(name === 'stdlib' ? { pinned: { toolchain: version.name } } : {})
		}))
	};
}

const modules: Ecosystem = {
	scheme: (name) => (isRuntime(name) ? runtimeScheme : npmScheme),
	async endOfLife(name): Promise<Lifecycle> {
		if (!isRuntime(name)) return {};
		const cycles = await requestJson<{ cycle: string; eol: string | boolean }[]>(
			'https://endoflife.date/api/go.json'
		);
		return Object.fromEntries(cycles.map(({ cycle, eol }) => [String(cycle), eol]));
	},
	async listReleases(name) {
		if (isRuntime(name)) return listRuntimeReleases(name);
		return { releases: await moduleReleases(name) };
	},
	async loadVulnerabilities(name, epss) {
		if (isRuntime(name)) return runtimeOsv.loadVulnerabilities(name, epss);
		const bounds = await moduleBounds(name);
		const stranded = await strandedVersions(name);
		const perModule = await Promise.all(
			[...bounds].map(async ([module, range]) =>
				(await osv.loadVulnerabilities(module, epss)).map((vulnerability) => {
					const exact = [
						...(vulnerability.exact ?? []).filter((version) => covers(version, range)),
						// 기본 경로의 범위는 그 경로에만 있는 +incompatible 버전에도 해당한다.
						...(module === name ? strandedIn(vulnerability.intervals, range, stranded) : [])
					];
					return {
						...vulnerability,
						intervals: vulnerability.intervals.flatMap((interval) => restrict(interval, range)),
						exact: exact.length ? exact : undefined
					};
				})
			)
		);
		// 경로마다 따로 물었으므로 같은 취약점이 다른 번호로 올 수 있다. 서로를 가리키면 하나로 묶는다.
		return mergeSameVulnerabilities(perModule.flat()).sort(
			(a, b) => b.published.localeCompare(a.published) || a.id.localeCompare(b.id)
		);
	},
	registryUrl: (name) =>
		isRuntime(name) ? 'https://pkg.go.dev/std' : `https://pkg.go.dev/${name}`,
	async queryAffectedIds(name, version) {
		if (isRuntime(name)) return runtimeOsv.queryAffectedIds(name, version);
		// gopkg.in/yaml.v2처럼 메이저가 올라가도 /vN 경로를 쓰지 않는 모듈은 기본 경로로 묻는다.
		const module = moduleOf(name, version);
		const exists = module === name || (await listTags(module)).length > 0;
		return osv.queryAffectedIds(exists ? module : name, version);
	}
};

export const go = withGithubProducts(modules, {
	ecosystem: 'go',
	osvEcosystem: 'Go',
	scheme: releaseScheme,
	namesOf: modulesOf
});
