import { field, fieldsOf, listOf, parseToml, textOf } from '../parse.ts';
import type { Declared, InputFile, Pin } from '../types.ts';
import { open, version } from './pins.ts';

/** 저장소가 같은 것으로 보는 이름(PEP 503). Flask_Cors와 flask-cors는 같다. */
export const pythonName = (name: string): string => name.toLowerCase().replace(/[-_.]+/g, '-');

/** 이름마다 잠금 파일에 적힌 버전들. */
export type LockedVersions = Map<string, Set<string>>;

/** poetry.lock, uv.lock, pdm.lock, Cargo.lock은 모두 `[[package]]`마다 name과 version을 적는다. */
export function readPackageBlocks(
	text: string,
	nameOf: (name: string) => string = (name) => name
): LockedVersions {
	const found: LockedVersions = new Map();
	let name: string | undefined;
	for (const line of text.split('\n')) {
		if (line.startsWith('[')) name = undefined;
		const match = /^(name|version) = "([^"]{1,200})"\s*$/.exec(line);
		if (match?.[1] === 'name') name = nameOf(match[2]);
		else if (match && name !== undefined) {
			found.set(name, (found.get(name) ?? new Set()).add(match[2]));
		}
	}
	return found;
}

/** 잠금 파일의 버전이 하나면 그 버전이고, 여러 개면 어느 것인지 알 수 없다. */
export function pinFromLock(versions: ReadonlySet<string> | undefined): Pin | undefined {
	if (!versions?.size) return undefined;
	return versions.size === 1 ? version([...versions][0]) : open('ambiguous');
}

function pinOf(specifier: string): Pin {
	if (!specifier || specifier === '*') return open('missing');
	const exact = /^={2,3}\s*([^\s,*]+)$/.exec(specifier)?.[1];
	return exact ? version(exact) : open('range');
}

const REQUIREMENT =
	/^([A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?)\s*(?:\[[^\]]{0,200}\])?\s*(?:@\s*(\S+)|\(?([^;()]*)\)?)/;

/** `requests[socks]>=2.31,<3 ; python_version > "3.8"` */
function readRequirement(text: string, file: string, lock?: LockedVersions): Declared | undefined {
	const match = REQUIREMENT.exec(text.trim());
	if (!match) return undefined;
	const [, name, url, specifier = ''] = match;
	return declare(name, specifier.trim(), url ? open('direct') : undefined, file, lock);
}

function declare(
	name: string,
	specifier: string,
	known: Pin | undefined,
	file: string,
	lock?: LockedVersions
): Declared {
	const pin = known ?? pinFromLock(lock?.get(pythonName(name))) ?? pinOf(specifier);
	return {
		source: 'pypi',
		name,
		written: pin.kind === 'version' ? pin.version : specifier || '*',
		pin,
		file
	};
}

const isDeclared = (item: Declared | undefined): item is Declared => item !== undefined;

/**
 * requirements.txt. 다른 파일을 부르는 줄(-r, -c)과 옵션은 건너뛴다.
 * pip-compile이나 uv가 만든 파일은 간접 의존성도 적고 `# via`로 까닭을 남긴다. 그때는 직접 적은 것만 센다.
 */
export function readRequirements(file: InputFile): Declared[] {
	const entries: { text: string; via: string }[] = [];
	const lines = file.text.replace(/\\\r?\n/g, ' ').split('\n');
	for (const raw of lines) {
		const line = raw.trim();
		if (line.startsWith('#')) {
			const last = entries.at(-1);
			if (last) last.via += ` ${line.slice(1).trim()}`;
			continue;
		}
		if (!line || line.startsWith('-')) continue;
		const comment = line.search(/\s#/);
		const body = comment < 0 ? line : line.slice(0, comment);
		entries.push({
			text: body.replace(/\s--hash[=\s].*$/, '').trim(),
			via: comment < 0 ? '' : line.slice(comment).trim().slice(1).trim()
		});
	}
	const compiled = entries.some(({ via }) => /^via\b/.test(via.trim()));
	const isDirect = (via: string) => /(?:^|\s)-r\s|\.(?:in|toml|txt|cfg|py)\b/.test(via);
	return entries
		.filter(({ via }) => !compiled || isDirect(via))
		.map(({ text }) => readRequirement(text, file.path))
		.filter(isDeclared);
}

/** Poetry는 `"^2.31"`이나 `{ version = "^2.31", extras = [...] }`, 받는 곳이 다르면 git, path, url을 적는다. */
function readPoetry(name: string, value: unknown, file: string, lock?: LockedVersions): Declared {
	const specifier = textOf(value) ?? textOf(field(value, 'version')) ?? '';
	const elsewhere = ['git', 'path', 'url'].some((key) => field(value, key) !== undefined);
	// Poetry에서 숫자만 적은 버전은 그 버전 하나다.
	const exact = /^\d+(?:\.\w+)*$/.test(specifier) ? version(specifier) : undefined;
	return declare(
		name,
		specifier,
		elsewhere ? open('direct') : (lockPin(name, lock) ?? exact),
		file,
		lock
	);
}

const lockPin = (name: string, lock?: LockedVersions) => pinFromLock(lock?.get(pythonName(name)));

export function readPyproject(file: InputFile, lock?: LockedVersions): Declared[] {
	const document = parseToml(file.text);
	const project = field(document, 'project');
	const own = pythonName(textOf(field(project, 'name')) ?? '');
	const requirements = [
		field(project, 'dependencies'),
		...Object.values(fieldsOf(field(project, 'optional-dependencies'))),
		...Object.values(fieldsOf(field(document, 'dependency-groups')))
	]
		.flatMap(listOf)
		.map(textOf)
		.filter((text) => text !== undefined);

	const poetry = field(field(document, 'tool'), 'poetry');
	const tables = [
		field(poetry, 'dependencies'),
		field(poetry, 'dev-dependencies'),
		...Object.values(fieldsOf(field(poetry, 'group'))).map((group) => field(group, 'dependencies'))
	];
	return [
		...requirements.map((text) => readRequirement(text, file.path, lock)).filter(isDeclared),
		...tables
			.flatMap((table) => Object.entries(fieldsOf(table)))
			.filter(([name]) => name.toLowerCase() !== 'python')
			.map(([name, value]) => readPoetry(name, value, file.path, lock))
	].filter(({ name }) => pythonName(name) !== own);
}
