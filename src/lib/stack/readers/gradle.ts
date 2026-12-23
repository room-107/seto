import { gradlePlugins, mavenBoms } from '../../../../stack.config.ts';
import { ancestorsOf, field, fieldsOf, parseToml, splitPath, textOf } from '../parse.ts';
import { BOOT_BOM, groupsDecidedBy, joinContested } from '../contested.ts';
import type { Declared, InputFile, ManagedBy, Pin } from '../types.ts';
import { open, version } from './pins.ts';

/**
 * Gradle 스크립트는 프로그램이라 전부 알 수는 없다. 실행하지 않고, 흔한 글자 그대로의 표기만 읽는다.
 * 한 줄씩 보므로 여러 줄에 나눠 적은 좌표와 함수로 만든 버전은 읽지 못한다.
 */

/** 주석을 지운다. 따옴표 안의 `//`(주소)는 둔다. */
function withoutComments(text: string): string {
	let result = '';
	let quote = '';
	for (let at = 0; at < text.length; at++) {
		const char = text[at];
		if (quote) {
			if (char === '\\') result += char + (text[++at] ?? '');
			else {
				if (char === quote || char === '\n') quote = '';
				result += char;
			}
		} else if (char === '/' && text[at + 1] === '/') {
			const end = text.indexOf('\n', at);
			at = end < 0 ? text.length : end - 1;
		} else if (char === '/' && text[at + 1] === '*') {
			const end = text.indexOf('*/', at + 2);
			at = end < 0 ? text.length : end + 1;
		} else {
			if (char === '"' || char === "'") quote = char;
			result += char;
		}
	}
	return result;
}

const CONFIGURATION =
	/^\s*(?:"?[a-zA-Z]*(?:[iI]mplementation|[aA]pi|[cC]ompile|[cC]ompileOnly|[cC]ompileOnlyApi|[rR]untime|[rR]untimeOnly|[aA]nnotationProcessor|[kK]apt|[kK]sp|developmentOnly|classpath|mavenBom)"?)\b/;
const COORDINATE = /(["'])([\w.-]+):([\w.-]+)(?::([^"':@\s]+))?(?:[:@][^"'\s]*)?\1/;
/** org.junit.platform 같은 그룹 이름은 아니다. */
const PLATFORM = /\b(?:platform|enforcedPlatform)\s*\(|\bmavenBom\b/;
const MAP_PART = /\b(group|name|version)\s*[:=]\s*(["'])([^"']*)\2/g;
const PLUGIN = /\bid\s*\(?\s*(["'])([\w.-]+)\1\s*\)?\s*version\s*\(?\s*(["'])([^"']+)\3/;
const ASSIGNMENTS = [
	/^\s*(?:def|val|var|const val|String)?\s*(?:ext\.|project\.ext\.)?([A-Za-z_][\w.]*)\s*(?::\s*String\s*)?=\s*(["'])([^"'$]+)\2\s*,?\s*$/,
	/\b(?:set|extra\.set)\(\s*["']([\w.-]+)["']\s*,\s*(["'])([^"'$]+)\2\s*\)/,
	/\b(?:extra|ext)\[\s*["']([\w.-]+)["']\s*\]\s*=\s*(["'])([^"'$]+)\2/
];
/** `val x by extra("1.2")` */
const BY_EXTRA = /\bval\s+(\w+)\s+by\s+extra\(\s*(["'])([^"'$]+)\2\s*\)/;

const MAX_LINE = 2000;

const linesOf = (text: string) =>
	withoutComments(text)
		.split('\n')
		.filter((line) => line.length <= MAX_LINE);

/** 이름마다 값. 서로 다른 값이 두 번 나오면 어느 것인지 알 수 없어 값을 비운다. */
type Variables = Map<string, string | undefined>;

function collectVariables(lines: string[]): Variables {
	const found: Variables = new Map();
	for (const line of lines) {
		for (const pattern of [...ASSIGNMENTS, BY_EXTRA]) {
			const match = pattern.exec(line);
			if (!match) continue;
			const [, name, , value] = match;
			found.set(name, found.has(name) && found.get(name) !== value ? undefined : value);
			break;
		}
	}
	return found;
}

function readProperties(text: string): Variables {
	const found: Variables = new Map();
	for (const line of text.split('\n')) {
		const match = /^\s*([\w.-]+)\s*[=:]\s*(.*?)\s*$/.exec(line.slice(0, MAX_LINE));
		if (match) found.set(match[1], match[2]);
	}
	return found;
}

/** `$이름`, `${이름}`, `${묶음.이름}`, `${property("이름")}`을 값으로 바꾼다. */
function resolveVersion(written: string, variables: Variables): Resolved {
	let missing: string | undefined;
	const text = written.replace(
		/\$\{([^{}]{1,200})\}|\$([A-Za-z_]\w*)/g,
		(whole, braced: string | undefined, plain: string | undefined) => {
			const inner = (braced ?? plain ?? '').trim();
			const quoted = /["']([\w.-]+)["']/.exec(inner)?.[1];
			const name = quoted ?? inner.replace(/^(?:rootProject\.|project\.)?(?:ext\.|extra\.)?/, '');
			const value = variables.get(name) ?? variables.get(name.slice(name.lastIndexOf('.') + 1));
			if (value === undefined) missing ??= name;
			return value ?? whole;
		}
	);
	if (missing !== undefined) return { written: text, pin: open('variable', missing) };
	return { written: text, pin: pinOf(text) };
}

function pinOf(text: string): Pin {
	if (/^latest\./.test(text)) return open('floating', text);
	return /[+[\](),]/.test(text) ? open('range') : version(text.replace(/!!$/, ''));
}

type Resolved = { written: string; pin: Pin };

/** 읽은 것 가운데 BOM이 정하는 그룹의 버전. */
function groupsOf(items: Declared[]): Map<string, Resolved> {
	return new Map(
		items
			.filter(({ name, pin }) => Object.hasOwn(mavenBoms, name) && pin.kind === 'version')
			.map(({ name, written, pin }) => [mavenBoms[name], { written, pin }])
	);
}

type Script = {
	file: InputFile;
	dir: string;
	lines: string[];
	variables: Variables;
	/** 이 스크립트가 버전을 정한 그룹. */
	groups: Map<string, Resolved>;
};

type Found = { group: string; artifact: string; written?: string; platform: boolean };

function readLine(line: string): Found | undefined {
	if (!CONFIGURATION.test(line)) return undefined;
	const platform = PLATFORM.test(line);
	const match = COORDINATE.exec(line);
	if (match) return { group: match[2], artifact: match[3], written: match[4], platform };
	const parts = new Map([...line.matchAll(MAP_PART)].map((part) => [part[1], part[3]]));
	const [group, artifact] = [parts.get('group'), parts.get('name')];
	return group && artifact
		? { group, artifact, written: parts.get('version'), platform }
		: undefined;
}

/** catalog는 버전 카탈로그에서 읽은 것이다. 거기서 정한 그룹의 버전은 버전 없이 적힌 좌표에 쓴다. */
export function readGradle(
	scripts: InputFile[],
	properties: InputFile[] = [],
	catalog: Declared[] = []
): Declared[] {
	const catalogGroups = groupsOf(catalog);
	const parsed: Script[] = scripts.map((file) => {
		const lines = linesOf(file.text);
		return {
			file,
			dir: splitPath(file.path).dir,
			lines,
			variables: collectVariables(lines),
			groups: new Map()
		};
	});
	const propertiesAt = new Map(
		properties.map((file) => [splitPath(file.path).dir, readProperties(file.text)])
	);

	/** 위 폴더의 스크립트와 gradle.properties에서 정한 값도 쓴다. 가까운 것이 먼저다. */
	const variablesFor = (dir: string): Variables => {
		const merged: Variables = new Map();
		for (const above of ancestorsOf(dir)) {
			const sources = [
				...parsed.filter((script) => script.dir === above).map((script) => script.variables),
				propertiesAt.get(above) ?? new Map()
			];
			for (const source of sources) {
				for (const [name, value] of source) if (!merged.has(name)) merged.set(name, value);
			}
		}
		return merged;
	};

	const platforms: Declared[] = [];
	for (const script of parsed) {
		const variables = variablesFor(script.dir);
		const adopt = (name: string, raw: string) => {
			if (!Object.hasOwn(mavenBoms, name)) return;
			const resolved = resolveVersion(raw, variables);
			script.groups.set(mavenBoms[name], resolved);
			platforms.push({ source: 'maven', name, ...resolved, file: script.file.path });
		};
		for (const line of script.lines) {
			const plugin = PLUGIN.exec(line);
			if (plugin && Object.hasOwn(gradlePlugins, plugin[2]))
				adopt(gradlePlugins[plugin[2]], plugin[4]);
			const found = readLine(line);
			if (found?.platform && found.written)
				adopt(`${found.group}:${found.artifact}`, found.written);
		}
	}

	const dependencies = parsed.flatMap((script) => {
		const variables = variablesFor(script.dir);
		const groupVersion = (group: string) =>
			ancestorsOf(script.dir)
				.flatMap((above) => parsed.filter((candidate) => candidate.dir === above))
				.map((candidate) => candidate.groups.get(group))
				.find((resolved) => resolved !== undefined) ?? catalogGroups.get(group);
		return script.lines.flatMap((line): Declared[] => {
			const found = readLine(line);
			if (!found || found.platform) return [];
			const resolved = found.written
				? resolveVersion(found.written, variables)
				: groupVersion(found.group);
			return [
				{
					source: 'maven',
					name: `${found.group}:${found.artifact}`,
					...(resolved ?? { written: '-', pin: open('managed') }),
					file: script.file.path
				}
			];
		});
	});
	return [...platforms, ...dependencies];
}

/** 버전을 정하는 방법을 바꾸는 설정. 식으로 적을 수 있어 무엇을 바꾸는지 읽지 않는다. */
const RULES = /\b(?:resolutionStrategy|eachDependency|dependencySet|enforcedPlatform)\b/;
/** 부트 플러그인이 정한 BOM을 그대로 가리키는 이름. */
const PLUGIN_BOM = /\bBOM_COORDINATES\b/;
/** `dependencyManagement` 안에서 하나씩 정한 버전. */
const PINNED = /^\s*dependency\s*\(?\s*(["'])([\w.-]+:[\w.-]+):[^"']+\1/;
const VERSION_PROPERTY = /\b(?!(?:project|ext|extra)\.)[\w-]+(?:\.[\w-]+)*[.-]version\b/g;

/**
 * 버전 없이 적힌 의존성의 버전을 정하는 스프링 부트. 스크립트 전부에서 한 버전만 쓸 때만 안다.
 * 스크립트가 여러 개여도 어느 설정이 어디까지 미치는지 가리지 않고, 하나라도 바꿀 수 있으면 다툰다고 본다.
 */
export function readGradleBoot(
	scripts: InputFile[],
	properties: InputFile[],
	declared: Declared[]
): ManagedBy | undefined {
	const pins = declared.filter(({ name }) => name === BOOT_BOM).map(({ pin }) => pin);
	const versions = new Set(pins.map((pin) => (pin.kind === 'version' ? pin.version : '')));
	const [boot] = versions;
	const lines = scripts.flatMap(({ text }) => linesOf(text));
	if (!boot || versions.size > 1 || lines.some((line) => RULES.test(line))) return undefined;

	const platforms = lines
		.filter((line) => PLATFORM.test(line) && !PLUGIN_BOM.test(line))
		.map((line) => COORDINATE.exec(line))
		.map((match) => (match ? `${match[2]}:${match[3]}` : ''))
		.filter((name) => name !== BOOT_BOM);
	const pinned = lines.flatMap((line) => PINNED.exec(line)?.[2] ?? []);
	const direct = declared.filter(({ pin }) => pin.kind === 'version').map(({ name }) => name);

	// 부트의 속성을 바꾸는 것은 의존성 관리 플러그인을 쓸 때만 통한다. 아니면 값을 믿지 않는다.
	const usesPlugin = lines.some((line) => line.includes('io.spring.dependency-management'));
	const values = new Map<string, Set<string>>(
		lines.join('\n').match(VERSION_PROPERTY)?.map((name) => [name, new Set()])
	);
	const sources = [collectVariables(lines), ...properties.map(({ text }) => readProperties(text))];
	for (const [name, value = ''] of sources.flatMap((source) => [...source])) {
		values.set(name, (values.get(name) ?? new Set()).add(value));
	}
	const own = [...values].map(([name, [value = '', ...others]]) => {
		const known = usesPlugin && value && !others.length && pinOf(value).kind === 'version';
		return [name, known ? value : ''];
	});
	return {
		boot,
		properties: Object.fromEntries(own),
		contested: joinContested(...platforms.map(groupsDecidedBy), pinned, direct)
	};
}

/** 버전 카탈로그(libs.versions.toml). 적힌 라이브러리를 모두 쓴다고 본다. */
export function readGradleCatalog(file: InputFile): Declared[] {
	const catalog = parseToml(file.text);
	const versions = field(catalog, 'versions');

	const versionText = (value: unknown): string | undefined =>
		textOf(value) ??
		textOf(field(value, 'strictly')) ??
		textOf(field(value, 'require')) ??
		textOf(field(value, 'prefer'));
	const versionOf = (value: unknown): string | undefined => {
		const reference = textOf(field(value, 'ref'));
		return versionText(reference === undefined ? value : field(versions, reference));
	};
	const declare = (name: string, written: string | undefined): Declared => ({
		source: 'maven',
		name,
		written: written ?? '-',
		pin: written ? pinOf(written) : open('managed'),
		file: file.path
	});

	const libraries = Object.values(fieldsOf(field(catalog, 'libraries'))).flatMap((entry) => {
		const short = textOf(entry)?.split(':');
		const module =
			(short ? short.slice(0, 2).join(':') : textOf(field(entry, 'module'))) ??
			`${textOf(field(entry, 'group')) ?? ''}:${textOf(field(entry, 'name')) ?? ''}`;
		if (!/^[^:]+:[^:]+$/.test(module)) return [];
		return [declare(module, short ? short[2] : versionOf(field(entry, 'version')))];
	});
	const plugins = Object.values(fieldsOf(field(catalog, 'plugins'))).flatMap((entry) => {
		const [id, short] = textOf(entry)?.split(':') ?? [textOf(field(entry, 'id')) ?? ''];
		if (!Object.hasOwn(gradlePlugins, id)) return [];
		return [declare(gradlePlugins[id], short ?? versionOf(field(entry, 'version')))];
	});

	// 카탈로그의 스프링 부트 플러그인도 버전 없는 그 그룹의 라이브러리에 버전을 정한다.
	const groups = groupsOf([...libraries, ...plugins]);
	return [...plugins, ...libraries].map((item) =>
		item.pin.kind === 'open' && item.pin.reason === 'managed'
			? { ...item, ...groups.get(item.name.split(':')[0]) }
			: item
	);
}
