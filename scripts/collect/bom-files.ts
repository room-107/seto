import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
	bomLine,
	readBom,
	type BomContents,
	type BomEntry,
	type BomFile
} from '#lib/stack/bom.ts';
import { mavenScheme } from '#lib/versions/maven.ts';
import type { ResolvedBom } from './maven-bom.ts';

/** 버전마다 BOM의 내용과, 풀지 못해 뺀 의존성의 수. */
export type BomVersions = Map<string, { managed: BomContents; unresolved: number }>;

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** 같은 계열의 버전들을 파일 하나로 묶는다. 대부분은 다음 버전에서도 같아 이어지는 구간으로 줄어든다. */
export function encodeBoms(boms: BomVersions): BomFile {
	const versions = [...boms.keys()].toSorted((a, b) => mavenScheme.compare(b, a));
	const timelines = new Map<string, string[]>();
	versions.forEach((version, at) => {
		for (const [name, { version: managed, property = '', imported = '' }] of boms.get(version)?.managed ??
			[]) {
			const key = [...name.split(':'), property, imported].join('\n');
			const timeline = timelines.get(key) ?? versions.map(() => '');
			timeline[at] = managed;
			timelines.set(key, timeline);
		}
	});

	const groups: BomFile['groups'] = {};
	const entries = new Map<string, BomEntry>();
	for (const [key, timeline] of [...timelines].toSorted(([a], [b]) => byText(a, b))) {
		const [group, artifact, property, imported] = key.split('\n');
		const runs: BomEntry['runs'] = [];
		for (const version of timeline) {
			const last = runs.at(-1);
			if (last?.[0] === version) last[1]++;
			else runs.push([version, 1]);
		}
		const same = [group, property, imported, JSON.stringify(runs)].join('\n');
		const found = entries.get(same);
		if (found) found.artifacts.push(artifact);
		else {
			const entry: BomEntry = {
				artifacts: [artifact],
				runs,
				...(property ? { property } : {}),
				...(imported === 'same' || imported === 'other' ? { imported } : {})
			};
			entries.set(same, entry);
			(groups[group] ??= []).push(entry);
		}
	}
	const unresolved = versions.flatMap((version): [string, number][] => {
		const count = boms.get(version)?.unresolved;
		return count ? [[version, count]] : [];
	});
	return {
		versions,
		groups,
		...(unresolved.length ? { unresolved: Object.fromEntries(unresolved) } : {})
	};
}

async function readFiles(dir: string): Promise<BomVersions> {
	const known: BomVersions = new Map();
	const names = await readdir(dir).catch(() => []);
	for (const name of names.filter((each) => each.endsWith('.json'))) {
		const file = JSON.parse(await readFile(path.join(dir, name), 'utf8')) as BomFile;
		for (const version of file.versions) {
			const managed = readBom(file, version);
			if (managed) known.set(version, { managed, unresolved: file.unresolved?.[version] ?? 0 });
		}
	}
	return known;
}

export type BomUpdate = {
	/** 이번에 새로 푼 버전. */
	added: string[];
	/** 답을 받지 못해 다음 수집에서 다시 받을 버전과 까닭. */
	failed: [version: string, reason: string][];
	/** 풀지 못한 의존성이 남은 버전. */
	incomplete: [version: string, count: number][];
};

/**
 * 아직 풀지 않은 버전만 받아 계열마다의 파일에 더한다. 한 번 나온 버전의 POM은 바뀌지 않는다.
 * 풀지 못한 것이 남은 버전은 저장소에 늦게 올라온 POM이 있을 수 있어 다시 받아 본다.
 */
export async function updateBoms(
	dir: string,
	versions: string[],
	resolve: (version: string) => Promise<ResolvedBom>
): Promise<BomUpdate> {
	const known = await readFiles(dir);
	const failed: BomUpdate['failed'] = [];
	const added: string[] = [];
	const wanted = versions.filter((version) => known.get(version)?.unresolved !== 0);
	await Promise.all(
		wanted.map(async (version) => {
			try {
				const { managed, unresolved } = await resolve(version);
				if (!managed.size) throw new Error('정해진 의존성이 없다');
				if (!known.has(version)) added.push(version);
				known.set(version, { managed, unresolved: unresolved.length });
			} catch (error) {
				failed.push([version, error instanceof Error ? error.message : String(error)]);
			}
		})
	);

	const changed = new Set(wanted.map(bomLine));
	await mkdir(dir, { recursive: true });
	for (const line of changed) {
		const inLine = new Map([...known].filter(([version]) => bomLine(version) === line));
		if (!inLine.size) continue;
		await writeFile(path.join(dir, `${line}.json`), JSON.stringify(encodeBoms(inLine)));
	}
	return {
		added,
		failed,
		incomplete: versions.flatMap((version): [string, number][] => {
			const count = known.get(version)?.unresolved;
			return count ? [[version, count]] : [];
		})
	};
}
