import { isSupporting, kindOfFile, type FileKind } from './kinds.ts';
import { ancestorsOf, field, parseJson, splitPath, textOf } from './parse.ts';
import { readCargoToml } from './readers/cargo.ts';
import { readComposerJson, readComposerLock } from './readers/composer.ts';
import { readCompose, readDockerfile } from './readers/docker.ts';
import { readGoMod } from './readers/go.ts';
import { readGradle, readGradleBoot, readGradleCatalog } from './readers/gradle.ts';
import { readPoms } from './readers/maven.ts';
import {
	readBunLock,
	readLockOnly,
	readPackageJson,
	readPackageLock,
	readPnpmLock,
	readYarnLock,
	type NodeLock
} from './readers/npm.ts';
import { readCentralVersions, readNugetConfig, readNugetProject } from './readers/nuget.ts';
import {
	pythonName,
	readPackageBlocks,
	readPyproject,
	readRequirements,
	type LockedVersions
} from './readers/python.ts';
import { readGemLock, readGemLockOnly, readGemfile, type GemLock } from './readers/ruby.ts';
import { readToolFile } from './readers/tool.ts';
import type { Declared, InputFile } from './types.ts';

export type ProjectResult = {
	declared: Declared[];
	/** 내용을 읽은 파일. */
	read: string[];
	/** 형식이 깨져 읽지 못한 파일. */
	broken: string[];
	/** 잠금 파일만 있어서 무엇을 직접 설치했는지 알 수 없다. */
	lockOnly: boolean;
};

type Known = { file: InputFile; dir: string; kind: FileKind };

const NODE_LOCKS: [FileKind, (text: string) => NodeLock][] = [
	['npmLock', readPackageLock],
	['pnpmLock', readPnpmLock],
	['yarnLock', readYarnLock],
	['bunLock', readBunLock]
];

/**
 * 받은 파일에서 직접 적은 스택을 모은다. 파일은 글로만 읽고 실행하지 않는다.
 * 파일 하나가 깨져 있어도 나머지는 읽는다.
 */
export function readProject(files: InputFile[]): ProjectResult {
	const known = files.flatMap((file): Known[] => {
		const kind = kindOfFile(file);
		return kind ? [{ file, dir: splitPath(file.path).dir, kind }] : [];
	});
	const broken = new Set<string>();
	const declared: Declared[] = [];

	const ofKind = (kind: FileKind) => known.filter((entry) => entry.kind === kind);

	function attempt<T>(paths: string[], read: () => T): T | undefined {
		try {
			return read();
		} catch {
			for (const path of paths) broken.add(path);
			return undefined;
		}
	}

	/** 그 종류의 파일을 폴더마다 읽어 둔다. */
	function readAll<T>(kind: FileKind, read: (file: InputFile) => T): Map<string, T> {
		return new Map(
			ofKind(kind).flatMap(({ file, dir }): [string, T][] => {
				const result = attempt([file.path], () => read(file));
				return result === undefined ? [] : [[dir, result]];
			})
		);
	}

	/** 그 폴더나 가장 가까운 위 폴더의 것. */
	const nearest = <T>(at: Map<string, T>, dir: string): T | undefined =>
		ancestorsOf(dir)
			.map((above) => at.get(above))
			.find((found) => found !== undefined);

	/**
	 * 같은 폴더의 잠금 파일. 없으면 작업 공간의 맨 위 것을 쓴다.
	 * 위 폴더라도 작업 공간이라고 적혀 있지 않으면 다른 프로젝트의 잠금 파일일 수 있어 쓰지 않는다.
	 */
	const lockFor = <T>(at: Map<string, T>, dir: string, manifest: FileKind, marker: string) =>
		at.get(dir) ??
		ancestorsOf(dir)
			.filter((above) =>
				ofKind(manifest).some((entry) => entry.dir === above && entry.file.text.includes(marker))
			)
			.map((above) => at.get(above))
			.find((found) => found !== undefined);

	const readEach = (kind: FileKind, read: (file: InputFile, dir: string) => Declared[]) => {
		for (const { file, dir } of ofKind(kind)) {
			declared.push(...(attempt([file.path], () => read(file, dir)) ?? []));
		}
	};

	/** 여러 파일을 같이 봐야 하는 종류. 하나가 깨졌으면 나머지만으로 다시 읽는다. */
	const readTogether = (
		entries: Known[],
		read: (files: InputFile[]) => Declared[],
		into: Declared[] = declared
	) => {
		const usable = entries.filter(
			({ file }) => attempt([file.path], () => read([file])) !== undefined
		);
		if (usable.length) into.push(...read(usable.map(({ file }) => file)));
	};

	readEach('compose', readCompose);
	readEach('dockerfile', readDockerfile);
	readEach('tool', readToolFile);

	const nodeLocks = NODE_LOCKS.map(([kind, read]) => readAll(kind, (file) => read(file.text)));
	const manifests = ofKind('packageJson');
	const parsedManifests = readAll('packageJson', (file) => parseJson(file.text));
	const ownNames = new Set(
		[...parsedManifests.values()].map((json) => textOf(field(json, 'name')))
	);
	const isWorkspace = (dir: string) => field(parsedManifests.get(dir), 'workspaces') !== undefined;
	readEach('packageJson', (file, dir) => {
		const locks = ancestorsOf(dir).flatMap((above) =>
			nodeLocks.flatMap((at, index) => {
				const lock = at.get(above);
				if (!lock) return [];
				// yarn.lock에는 어느 폴더의 것인지 적혀 있지 않다. 작업 공간이 아니면 위 폴더의 것을 쓰지 않는다.
				if (NODE_LOCKS[index][0] === 'yarnLock' && above !== dir && !isWorkspace(above)) return [];
				return [{ dir: above ? dir.slice(above.length + 1) : dir, lock }];
			})
		);
		return readPackageJson(file, locks).filter(({ name }) => !ownNames.has(name));
	});
	if (!manifests.length) {
		NODE_LOCKS.forEach(([kind], index) => {
			readEach(kind, (file, dir) => {
				const lock = nodeLocks[index].get(dir);
				return lock ? readLockOnly(file, lock) : [];
			});
		});
	}

	readTogether(ofKind('pom'), readPoms);

	const catalog = ofKind('gradleCatalog').flatMap(
		({ file }) => attempt([file.path], () => readGradleCatalog(file)) ?? []
	);
	const properties = ofKind('gradleProperties').map(({ file }) => file);
	const gradle: Declared[] = [...catalog];
	readTogether(ofKind('gradle'), (scripts) => readGradle(scripts, properties, catalog), gradle);
	const scripts = ofKind('gradle').map(({ file }) => file);
	const managedBy = readGradleBoot(scripts, properties, gradle);
	declared.push(
		...gradle.map((item) =>
			managedBy && scripts.length && item.pin.kind === 'open' && item.pin.reason === 'managed'
				? { ...item, managedBy }
				: item
		)
	);

	const pythonLocks: Map<string, LockedVersions> = readAll('pythonLock', (file) =>
		readPackageBlocks(file.text, pythonName)
	);
	readEach('requirements', readRequirements);
	readEach('pyproject', (file, dir) =>
		readPyproject(file, lockFor(pythonLocks, dir, 'pyproject', '[tool.uv.workspace]'))
	);

	readEach('goMod', readGoMod);

	const composerLocks = readAll('composerLock', (file) => readComposerLock(file.text));
	readEach('composerJson', (file, dir) => readComposerJson(file, composerLocks.get(dir)));

	const gemLocks: Map<string, GemLock> = readAll('gemfileLock', (file) => readGemLock(file.text));
	readEach('gemfile', (file, dir) => readGemfile(file, gemLocks.get(dir)));
	if (!ofKind('gemfile').length) readEach('gemfileLock', readGemLockOnly);

	// 이름 없이 붙여넣은 [[package]] 목록은 Python으로 읽는다. Cargo.lock은 이름으로만 안다.
	const cargoLocks = readAll('cargoLock', (file) => readPackageBlocks(file.text));
	readEach('cargoToml', (file, dir) =>
		readCargoToml(file, lockFor(cargoLocks, dir, 'cargoToml', '[workspace'))
	);

	const central = readAll('nugetCentral', readCentralVersions);
	readEach('nugetProject', (file, dir) => readNugetProject(file, nearest(central, dir)));
	readEach('nugetConfig', readNugetConfig);

	return {
		declared,
		read: known.map(({ file }) => file.path).filter((path) => !broken.has(path)),
		broken: [...broken],
		lockOnly: known.length > 0 && known.every(({ kind }) => isSupporting(kind)) && !declared.length
	};
}
