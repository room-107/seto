import semver from 'semver';
import { mergeSpecs } from '#lib/judge/affected.ts';
import { covers, restrict, type Bounds } from '#lib/judge/module-bounds.ts';
import { npmScheme } from '#lib/versions/npm.ts';
import { osvBacked, type Ecosystem } from '../ecosystem.ts';
import { HttpError, request, requestJson } from '../http.ts';

/**
 * Go 모듈은 메이저 2부터 경로가 달라진다(github.com/labstack/echo, .../echo/v4, .../echo/v5).
 * 설정에는 기본 경로만 적고, 여기서 뒤따르는 경로를 찾아 한 패키지로 합친다.
 * 버전은 v가 붙은 시맨틱 버전이라 npm과 같은 규칙으로 비교한다.
 */

const MAX_MAJOR = 9;
const PROXY = 'https://proxy.golang.org';

const escapePath = (module: string) => module.replace(/[A-Z]/g, (letter) => `!${letter.toLowerCase()}`);

/** 프록시에 없는 모듈이나 태그는 undefined다. */
async function orMissing<T>(task: () => Promise<T>): Promise<T | undefined> {
	try {
		return await task();
	} catch (error) {
		if (error instanceof HttpError && (error.status === 404 || error.status === 410)) return undefined;
		throw error;
	}
}

const tagLists = new Map<string, Promise<string[]>>();

function listTags(module: string): Promise<string[]> {
	let tags = tagLists.get(module);
	if (!tags) {
		tags = orMissing(async () =>
			(await request(`${PROXY}/${escapePath(module)}/@v/list`)).text()
		).then((body) => body?.split('\n').filter(Boolean) ?? []);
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

const osv = osvBacked('Go', npmScheme);

export const go: Ecosystem = {
	scheme: () => npmScheme,
	async listReleases(name) {
		const perModule = await Promise.all(
			modulesOf(name).map(async (module) => {
				const tags = await listTags(module);
				return Promise.all(
					tags.map(async (tag) => {
						const info = await orMissing(() =>
							requestJson<{ Time: string }>(`${PROXY}/${escapePath(module)}/@v/${tag}.info`)
						);
						return info ? { version: tag, released: info.Time.slice(0, 10) } : undefined;
					})
				);
			})
		);
		const releases = perModule.flat().filter((release) => release !== undefined);
		// 같은 번호가 /vN 경로와 기본 경로(+incompatible)에 둘 다 있으면 /vN 경로의 것을 쓴다(chi v4.0.4).
		const proper = new Set(
			releases
				.filter((release) => !release.version.includes('+incompatible'))
				.map((release) => release.version)
		);
		return {
			releases: releases.filter(
				(release) =>
					!release.version.includes('+incompatible') ||
					!proper.has(release.version.replace('+incompatible', ''))
			)
		};
	},
	async loadVulnerabilities(name, epss) {
		const bounds = await moduleBounds(name);
		const perModule = await Promise.all(
			[...bounds].map(async ([module, range]) =>
				(await osv.loadVulnerabilities(module, epss)).map((vulnerability) => ({
					...vulnerability,
					intervals: vulnerability.intervals.flatMap((interval) => restrict(interval, range)),
					exact: vulnerability.exact?.filter((version) => covers(version, range))
				}))
			)
		);
		const byId = new Map<string, (typeof perModule)[number][number]>();
		for (const vulnerability of perModule.flat()) {
			const existing = byId.get(vulnerability.id);
			if (!existing) {
				byId.set(vulnerability.id, vulnerability);
				continue;
			}
			const merged = mergeSpecs([
				{ intervals: existing.intervals, exact: existing.exact ?? [] },
				{ intervals: vulnerability.intervals, exact: vulnerability.exact ?? [] }
			]);
			byId.set(vulnerability.id, {
				...existing,
				intervals: merged.intervals,
				exact: merged.exact.length ? merged.exact : undefined
			});
		}
		return [...byId.values()].sort(
			(a, b) => b.published.localeCompare(a.published) || a.id.localeCompare(b.id)
		);
	},
	registryUrl: (name) => `https://pkg.go.dev/${name}`,
	queryAffectedIds(name, version) {
		const module = moduleOf(name, version);
		return osv.queryAffectedIds(module, version);
	}
};
