import { splitPath } from './parse.ts';
import { TOOL_FILES } from './supported.ts';
import type { InputFile } from './types.ts';

/** 읽을 줄 아는 파일의 종류. */
export type FileKind =
	| 'compose'
	| 'dockerfile'
	| 'tool'
	| 'packageJson'
	| 'npmLock'
	| 'pnpmLock'
	| 'yarnLock'
	| 'bunLock'
	| 'pom'
	| 'gradle'
	| 'gradleProperties'
	| 'gradleCatalog'
	| 'requirements'
	| 'pyproject'
	| 'pythonLock'
	| 'goMod'
	| 'composerJson'
	| 'composerLock'
	| 'gemfile'
	| 'gemfileLock'
	| 'cargoToml'
	| 'cargoLock'
	| 'nugetProject'
	| 'nugetCentral'
	| 'nugetConfig';

const NAMES = new Map<string, FileKind>([
	['.tool-versions', 'tool'],
	['rust-toolchain.toml', 'tool'],
	...[...TOOL_FILES.keys()].map((name): [string, FileKind] => [name, 'tool']),
	['package.json', 'packageJson'],
	['package-lock.json', 'npmLock'],
	['npm-shrinkwrap.json', 'npmLock'],
	['pnpm-lock.yaml', 'pnpmLock'],
	['yarn.lock', 'yarnLock'],
	['bun.lock', 'bunLock'],
	['pom.xml', 'pom'],
	['gradle.properties', 'gradleProperties'],
	['pyproject.toml', 'pyproject'],
	['poetry.lock', 'pythonLock'],
	['uv.lock', 'pythonLock'],
	['pdm.lock', 'pythonLock'],
	['go.mod', 'goMod'],
	['composer.json', 'composerJson'],
	['composer.lock', 'composerLock'],
	['gemfile', 'gemfile'],
	['gemfile.lock', 'gemfileLock'],
	['cargo.toml', 'cargoToml'],
	['cargo.lock', 'cargoLock'],
	['directory.packages.props', 'nugetCentral'],
	['packages.config', 'nugetConfig']
]);

const PATTERNS: [RegExp, FileKind][] = [
	[/^(?:docker-)?compose(?:[._-][\w.-]+)?\.ya?ml$/, 'compose'],
	[
		/^(?:docker|container)file(?:[._-](?![\w.-]*\.(?:js|ts|map|md|json|html|css)$)[\w.-]+)?$/,
		'dockerfile'
	],
	[/^[\w.-]+\.(?:docker|container)file$/, 'dockerfile'],
	[/\.gradle(?:\.kts)?$/, 'gradle'],
	[/\.versions\.toml$/, 'gradleCatalog'],
	[/^(?:[\w.-]+[._-])?requirements(?:[._-][\w.-]+)?\.txt$/, 'requirements'],
	[/\.(?:cs|fs|vb)proj$/, 'nugetProject']
];

/** 이름으로 종류를 안다. 모르는 이름이면 undefined다. */
export function kindOf(path: string): FileKind | undefined {
	const { dir, base } = splitPath(path);
	const name = base.toLowerCase();
	if (name.endsWith('.dockerignore')) return undefined;
	return (
		NAMES.get(name) ??
		PATTERNS.find(([pattern]) => pattern.test(name))?.[1] ??
		(/(?:^|\/)requirements$/.test(dir) && name.endsWith('.txt') ? 'requirements' : undefined)
	);
}

/** 버전만 정하는 파일. 무엇을 직접 설치했는지는 옆의 다른 파일이 말한다. 종류마다 그 다른 파일의 종류다. */
const SUPPORTED: ReadonlyMap<FileKind, FileKind> = new Map<FileKind, FileKind>([
	['npmLock', 'packageJson'],
	['pnpmLock', 'packageJson'],
	['yarnLock', 'packageJson'],
	['bunLock', 'packageJson'],
	['gradleProperties', 'gradle'],
	['pythonLock', 'pyproject'],
	['composerLock', 'composerJson'],
	['gemfileLock', 'gemfile'],
	['cargoLock', 'cargoToml'],
	['nugetCentral', 'nugetProject']
]);

export const isSupporting = (kind: FileKind): boolean => SUPPORTED.has(kind);

/** 이 파일이 버전을 정해 주는 파일의 종류. */
export const supportedBy = (kind: FileKind): FileKind | undefined => SUPPORTED.get(kind);

/**
 * 이름이 없는 글(붙여넣기)의 종류를 내용으로 짐작한다. 적힌 표현이 모두 있으면 그 종류고, 위에서부터 먼저 맞는 것을 쓴다.
 * 줄 하나 안에서만 찾는 식만 쓴다. 여러 줄을 건너뛰는 식은 긴 글에서 끝나지 않을 수 있다.
 */
const JSON_KINDS: [RegExp[], FileKind][] = [
	[[/"lockfileVersion"[ \t]*:/, /"workspaces"[ \t]*:[ \t]*\{/], 'bunLock'],
	[[/"lockfileVersion"[ \t]*:/], 'npmLock'],
	[[/"packages-dev"[ \t]*:/], 'composerLock'],
	[[/"require(?:-dev)?"[ \t]*:[ \t]*\{/], 'composerJson'],
	[[/"(?:dependencies|devDependencies|optionalDependencies)"[ \t]*:[ \t]*\{/], 'packageJson']
];

const TEXT_KINDS: [RegExp[], FileKind][] = [
	[[/<project[ \t>]/, /<\/project>/], 'pom'],
	[[/<PackageVersion[ \t]/], 'nugetCentral'],
	[[/<PackageReference[ \t]/], 'nugetProject'],
	[[/<packages>/, /<package[ \t]/], 'nugetConfig'],
	[[/^lockfileVersion:/m], 'pnpmLock'],
	[[/^# yarn lockfile|^__metadata:/m], 'yarnLock'],
	[[/^module[ \t]+\S/m, /^(?:go|require)[ \t]/m], 'goMod'],
	[[/^services:/m, /^[ \t]+image:/m], 'compose'],
	[[/^GEM[ \t]*$/m], 'gemfileLock'],
	[[/^[ \t]*gem[ \t]+['"]/m], 'gemfile'],
	[[/^\[libraries\]/m], 'gradleCatalog'],
	[[/^\[(?:project|tool\.poetry|dependency-groups)[\].]/m], 'pyproject'],
	[[/^\[\[package\]\]/m], 'pythonLock'],
	[[/^\[(?:dependencies|workspace\.dependencies|dev-dependencies)[\].]/m], 'cargoToml'],
	[[/^[ \t]*(?:plugins|dependencies)[ \t]*\{/m], 'gradle'],
	[[/^[ \t]*FROM[ \t]+\S/im], 'dockerfile'],
	[[/^(?:nodejs|python|ruby|golang|java|rust)[ \t]+[\w.+-]+[ \t]*$/m], 'tool'],
	[[/^[A-Za-z0-9][\w.-]*(?:\[[\w,. -]*\])?[ \t]*(?:[=~<>!]=|[<>])[ \t]*\d/m], 'requirements']
];

const SNIFFED = 200_000;

/** 이름으로 먼저 알아보고, 모르는 이름이면 내용으로 짐작한다. */
export const kindOfFile = ({ path, text }: InputFile): FileKind | undefined =>
	kindOf(path) ?? sniffKind(text);

export function sniffKind(text: string): FileKind | undefined {
	const head = text.slice(0, SNIFFED).trimStart();
	const kinds = head.startsWith('{') ? JSON_KINDS : TEXT_KINDS;
	return kinds.find(([patterns]) => patterns.every((pattern) => pattern.test(head)))?.[1];
}
