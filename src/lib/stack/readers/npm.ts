import semver from 'semver';
import { field, fieldsOf, listOf, parseJson, parseYaml, textEntries, textOf } from '../parse.ts';
import type { Declared, InputFile, Pin } from '../types.ts';
import { open, version } from './pins.ts';

/** 잠금 파일이 정한 결과. own은 저장소 안의 자기 패키지라 세지 않는다. */
export type Locked = { name?: string; version: string } | 'own' | undefined;

/** 직접 설치한 패키지를 적은 곳 하나. dir은 잠금 파일이 있는 폴더에서 본 경로고 맨 위는 빈 글자다. */
export type Importer = { dir: string; dependencies: [name: string, range: string][] };

export type NodeLock = {
	find(dir: string, name: string, range: string): Locked;
	/** 잠금 파일만 있을 때 직접 설치한 패키지. 적혀 있지 않은 형식은 빈 목록이다. */
	importers: Importer[];
};

const DEPENDENCY_FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies'];

const directDependencies = (manifest: unknown): [string, string][] =>
	DEPENDENCY_FIELDS.flatMap((name) => textEntries(field(manifest, name)));

/** 저장소 안의 다른 폴더를 가리킨다. */
const OWN = /^(?:workspace|file|link|portal):/;
/** 레지스트리가 아닌 곳에서 받는다. `사용자/저장소`는 GitHub를 뜻한다. */
const DIRECT = /^(?:git[+:@]|https?:|github:|gitlab:|bitbucket:|gist:|[\w.-]+\/[\w.-]+(?:#|$))/;
/** `npm:이름@범위`는 다른 이름으로 설치한 패키지다. */
const ALIAS = /^npm:((?:@[^/@]+\/)?[^/@]+)(?:@(.*))?$/;

const splitName = (text: string): [name: string, rest: string] => {
	const at = text.indexOf('@', 1);
	return at < 0 ? [text, ''] : [text.slice(0, at), text.slice(at + 1)];
};

export function readPackageLock(text: string): NodeLock {
	const lock = parseJson(text);
	const packages = fieldsOf(field(lock, 'packages'));
	const legacy = field(lock, 'dependencies');
	const importers = Object.entries(packages)
		.filter(([path]) => !/(?:^|\/)node_modules\//.test(path))
		.map(([dir, entry]) => ({ dir, dependencies: directDependencies(entry) }));

	return {
		importers,
		find(dir, name) {
			// 이 잠금 파일이 관리하지 않는 폴더는 버전을 알 수 없다. 옛 형식에는 맨 위 폴더만 있다.
			if (dir && !Object.hasOwn(packages, dir)) return undefined;
			const parts = dir ? dir.split('/') : [];
			for (let depth = parts.length; depth >= 0; depth--) {
				const path = [...parts.slice(0, depth), 'node_modules', name].join('/');
				const entry = field(packages, path);
				if (!entry) continue;
				if (field(entry, 'link')) return 'own';
				const found = textOf(field(entry, 'version'));
				return found ? { name: textOf(field(entry, 'name')), version: found } : undefined;
			}
			const found = textOf(field(field(legacy, name), 'version'));
			return found ? { version: found } : undefined;
		}
	};
}

/** `15.1.2(react@19.0.0)`, `/next@15.1.2(...)`, `15.1.2_react@19.0.0`에서 이름과 버전만. */
function readPnpmVersion(written: string): Locked {
	if (OWN.test(written)) return 'own';
	const plain = written.replace(/[(_].*$/, '').replace(/^\//, '');
	if (semver.valid(plain)) return { version: plain };
	const [name, rest] = splitName(plain);
	if (semver.valid(rest)) return { name, version: rest };
	const slash = plain.lastIndexOf('/');
	const tail = plain.slice(slash + 1);
	return slash > 0 && semver.valid(tail)
		? { name: plain.slice(0, slash), version: tail }
		: undefined;
}

/** 전체 의존성 목록(packages, snapshots)은 길고 쓰지 않으므로 그 앞에서 자르고 읽는다. */
const PNPM_REST = /^(?:packages|snapshots):/m;

export function readPnpmLock(text: string): NodeLock {
	const documents = text
		.split(/^---[ \t]*$/m)
		.map((document) => document.slice(0, PNPM_REST.exec(document)?.index))
		.filter((document) => document.trim())
		.map(parseYaml);
	// 새 형식은 pnpm 자신의 잠금 문서를 앞에 더 둔다. 저장소의 패키지는 마지막 문서에 있다.
	const lock = documents.findLast(
		(document) =>
			field(document, 'importers') ||
			field(document, 'dependencies') ||
			field(document, 'devDependencies')
	);
	const found = Object.entries(fieldsOf(field(lock, 'importers')));
	const importers = new Map(
		(found.length ? found : [['.', lock] as [string, unknown]]).map(([dir, importer]) => {
			const specifiers = field(importer, 'specifiers');
			const entries = DEPENDENCY_FIELDS.flatMap((name) =>
				Object.entries(fieldsOf(field(importer, name)))
			).map(([name, entry]): [string, { range: string; locked: Locked }] => [
				name,
				{
					range: textOf(field(entry, 'specifier')) ?? textOf(field(specifiers, name)) ?? '',
					locked: readPnpmVersion(textOf(entry) ?? textOf(field(entry, 'version')) ?? '')
				}
			]);
			return [dir === '.' ? '' : dir, new Map(entries)];
		})
	);
	return {
		importers: [...importers].map(([dir, entries]) => ({
			dir,
			dependencies: [...entries].map(([name, { range }]) => [name, range])
		})),
		find: (dir, name) => importers.get(dir)?.get(name)?.locked
	};
}

/** 1판과 그 뒤의 판이 모두 `이름@범위, 이름@범위:` 아래에 version을 적는다. */
export function readYarnLock(text: string): NodeLock {
	const entries = new Map<string, Locked>();
	let keys: string[] = [];
	for (const line of text.split('\n')) {
		if (/^[^\s#].*:\s*$/.test(line)) {
			keys = line
				.trim()
				.slice(0, -1)
				.split(',')
				.map((key) => key.trim().replace(/^"|"$/g, ''));
			continue;
		}
		const match = /^ {2}(version|resolution):? "?([^"\s]+)"?\s*$/.exec(line);
		if (!match) continue;
		if (match[1] === 'version') {
			for (const key of keys) entries.set(key, { version: match[2] });
		} else {
			// `"rolldown-vite@npm:7.1.0"`. 다른 이름으로 설치한 패키지는 여기에 진짜 이름이 있다.
			const [name, rest] = splitName(match[2]);
			for (const key of keys) {
				const entry = entries.get(key);
				if (rest.startsWith('workspace:')) entries.set(key, 'own');
				else if (typeof entry === 'object') entries.set(key, { ...entry, name });
			}
		}
	}
	return {
		importers: [],
		find(_dir, name, range) {
			const found = entries.get(`${name}@${range}`) ?? entries.get(`${name}@npm:${range}`);
			// 1판은 다른 이름으로 설치한 것도 `이름@npm:진짜이름@범위`로만 적는다.
			const alias = ALIAS.exec(range)?.[1];
			return typeof found === 'object' && alias ? { ...found, name: alias } : found;
		}
	};
}

/** 끝에 쉼표가 남은 JSON이다. */
export function readBunLock(text: string): NodeLock {
	const lock = parseJson(text.replace(/,(\s{0,200}[}\]])/g, '$1'));
	const packages = fieldsOf(field(lock, 'packages'));
	const workspaces = Object.entries(fieldsOf(field(lock, 'workspaces')));
	const nameOf = new Map(workspaces.map(([dir, entry]) => [dir, textOf(field(entry, 'name'))]));
	return {
		importers: workspaces.map(([dir, entry]) => ({ dir, dependencies: directDependencies(entry) })),
		find(dir, name) {
			if (!nameOf.has(dir)) return undefined;
			const entry = field(packages, `${nameOf.get(dir)}/${name}`) ?? field(packages, name);
			const [real, rest] = splitName(textOf(listOf(entry)[0]) ?? '');
			if (rest.startsWith('workspace:')) return 'own';
			return semver.valid(rest) ? { name: real, version: rest } : undefined;
		}
	};
}

/** 잠금 파일 없이 범위만 보고 아는 것. */
function pinOfRange(range: string): Pin {
	const text = range.trim();
	if (DIRECT.test(text)) return open('direct');
	const exact = semver.valid(text.replace(/^=\s*/, ''));
	if (exact) return version(exact);
	if (/^[a-z][\w-]*$/i.test(text) && !/^[xX]$/.test(text)) return open('floating', text);
	return !text || text === '*' ? open('missing') : open('range');
}

function readDependency(
	name: string,
	range: string,
	locked: Locked,
	file: string
): Declared | undefined {
	if (locked === 'own' || OWN.test(range)) return undefined;
	const alias = ALIAS.exec(range);
	const wanted = alias ? (alias[2] ?? '') : range;
	return {
		source: 'npm',
		name: locked?.name ?? alias?.[1] ?? name,
		written: locked?.version ?? (wanted || '*'),
		pin: locked ? version(locked.version) : pinOfRange(wanted),
		file
	};
}

const isDeclared = (item: Declared | undefined): item is Declared => item !== undefined;

/** locks는 가까운 폴더의 것부터다. dir은 그 잠금 파일이 있는 폴더에서 본 package.json의 폴더다. */
export function readPackageJson(
	file: InputFile,
	locks: { dir: string; lock: NodeLock }[] = []
): Declared[] {
	return directDependencies(parseJson(file.text))
		.map(([name, range]) => {
			const locked = locks
				.map(({ dir, lock }) => lock.find(dir, name, range))
				.find((found) => found !== undefined);
			return readDependency(name, range, locked, file.path);
		})
		.filter(isDeclared);
}

/** package.json 없이 잠금 파일만 받았을 때. */
export function readLockOnly(file: InputFile, lock: NodeLock): Declared[] {
	return lock.importers
		.flatMap(({ dir, dependencies }) =>
			dependencies.map(([name, range]) =>
				readDependency(name, range, lock.find(dir, name, range), file.path)
			)
		)
		.filter(isDeclared);
}
