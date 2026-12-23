import { mavenBoms } from '../../../../stack.config.ts';
import { BOOT_BOM, groupsDecidedBy, joinContested, type Contested } from '../contested.ts';
import {
	childOf,
	childText,
	childrenOf,
	joinPath,
	parseXml,
	splitPath,
	type XmlNode
} from '../parse.ts';
import type { Declared, InputFile, ManagedBy, Pin } from '../types.ts';
import { open, version } from './pins.ts';

type Pom = {
	path: string;
	project: XmlNode;
	artifact?: string;
	parent?: { group: string; artifact: string; version: string; path: string };
};

/** 위 POM에서 물려받은 것까지 합친 값. */
type Context = {
	properties: Map<string, string>;
	/** dependencyManagement가 정한 버전. */
	managed: Map<string, string>;
	/** 가져온 BOM이 정하는 그룹의 버전. */
	groups: Map<string, string>;
	/** 버전을 정하는 스프링 부트. 여러 번 정해 어느 것인지 알 수 없으면 unclear다. */
	boot?: Omit<ManagedBy, 'properties'> | 'unclear';
	/** 받은 파일 가운데 없는 상위 POM이 있다. 거기서 무엇을 정하는지 모른다. */
	unknownParent: boolean;
	/** 프로필이 바꿀 수 있는 속성. 어느 프로필을 켜는지 모른다. */
	profiled: Set<string>;
};

const BOOT_PARENT = 'org.springframework.boot:spring-boot-starter-parent';

function readPom(file: InputFile): Pom {
	const project = childOf(parseXml(file.text), 'project');
	if (!project) throw new Error('pom.xml: project not found');
	const parent = childOf(project, 'parent');
	const relative = childText(parent, 'relativePath') ?? '../pom.xml';
	const target = joinPath(splitPath(file.path).dir, relative);
	return {
		path: file.path,
		project,
		artifact: childText(project, 'artifactId'),
		parent: parent && {
			group: childText(parent, 'groupId') ?? '',
			artifact: childText(parent, 'artifactId') ?? '',
			version: childText(parent, 'version') ?? '',
			path: /\.xml$/i.test(target) ? target : `${target}/pom.xml`
		}
	};
}

const MAX_LOOKUPS = 10;

/** `${이름}`을 값으로 바꾼다. 모르는 이름이 남으면 그대로 둔다. */
export function expand(text: string, properties: Map<string, string>): string {
	let result = text;
	for (let round = 0; round < MAX_LOOKUPS && result.includes('${'); round++) {
		const next = result.replace(/\$\{([^${}]{1,200})\}/g, (whole, name: string) =>
			(properties.get(name.trim()) ?? whole).slice(0, 200)
		);
		if (next === result) break;
		result = next.slice(0, 2000);
	}
	return result;
}

function pinOf(written: string): Pin {
	const variable = /\$\{([^}]*)\}/.exec(written)?.[1];
	if (variable !== undefined) return open('variable', variable);
	if (/^(?:LATEST|RELEASE)$/.test(written)) return open('floating', written);
	const exact = /^\[([^,[\]()]+)\]$/.exec(written)?.[1];
	if (exact) return version(exact.trim());
	return /[[\](),]/.test(written) ? open('range') : version(written);
}

const coordinate = (node: XmlNode, properties: Map<string, string>) => ({
	group: expand(childText(node, 'groupId') ?? '', properties),
	artifact: expand(childText(node, 'artifactId') ?? '', properties)
});

/**
 * 받은 pom.xml을 모두 같이 읽는다. 위 POM이 받은 파일 안에 있으면 속성과 버전을 물려받는다.
 * 저장소에 있는 POM은 받지 않으므로, 거기서 정한 버전은 표(mavenBoms)에 있는 그룹만 안다.
 */
export function readPoms(files: InputFile[]): Declared[] {
	const poms = new Map(files.map((file) => [file.path, readPom(file)]));
	const contexts = new Map<string, Context>();
	const own = new Set([...poms.values()].map(({ artifact }) => artifact));

	function contextOf(pom: Pom, depth = 0): Context {
		const known = contexts.get(pom.path);
		if (known) return known;
		const above = pom.parent && poms.get(pom.parent.path);
		const inherited =
			above && above !== pom && above.artifact === pom.parent?.artifact && depth < MAX_LOOKUPS
				? contextOf(above, depth + 1)
				: undefined;
		const properties = new Map(inherited?.properties);
		for (const node of childOf(pom.project, 'properties')?.children ?? []) {
			properties.set(node.name, node.text.trim());
		}
		if (pom.parent) {
			properties.set('project.parent.version', pom.parent.version);
			properties.set('parent.version', pom.parent.version);
		}
		const ownVersion = childText(pom.project, 'version') ?? pom.parent?.version;
		if (ownVersion) properties.set('project.version', ownVersion);

		const profiles = childrenOf(childOf(pom.project, 'profiles'), 'profile');
		const profiled = profiles.flatMap((profile) =>
			(childOf(profile, 'properties')?.children ?? []).map(({ name }) => name)
		);
		const context: Context = {
			properties,
			managed: new Map(inherited?.managed),
			groups: new Map(inherited?.groups),
			boot: inherited?.boot,
			unknownParent: inherited ? inherited.unknownParent : pom.parent !== undefined,
			profiled: new Set([...(inherited?.profiled ?? []), ...profiled])
		};
		const adopt = (name: string, written: string) => {
			if (Object.hasOwn(mavenBoms, name) && written) context.groups.set(mavenBoms[name], written);
		};
		if (pom.parent) {
			const written = expand(pom.parent.version, properties);
			adopt(`${pom.parent.group}:${pom.parent.artifact}`, written);
		}
		const managed = childOf(pom.project, 'dependencyManagement', 'dependencies');
		for (const node of childrenOf(managed, 'dependency')) {
			const { group, artifact } = coordinate(node, properties);
			const written = expand(childText(node, 'version') ?? '', properties);
			if (childText(node, 'scope') === 'import') adopt(`${group}:${artifact}`, written);
			else if (written) context.managed.set(`${group}:${artifact}`, written);
		}
		context.boot = bootOf(pom, context);
		contexts.set(pom.path, context);
		return context;
	}

	/** 이 POM이나 위 POM에서 쓰는 스프링 부트. 다른 BOM이 먼저 정할 수 있는 것도 함께 적는다. */
	function bootOf({ project, parent }: Pom, context: Context): Context['boot'] {
		const { properties, boot: inherited, unknownParent } = context;
		const profiles = childrenOf(childOf(project, 'profiles'), 'profile');
		if (profiles.some((profile) => childOf(profile, 'dependencyManagement'))) return 'unclear';
		if (inherited === 'unclear') return inherited;
		const imports = childrenOf(childOf(project, 'dependencyManagement', 'dependencies'), 'dependency')
			.filter((node) => childText(node, 'scope') === 'import')
			.map((node) => {
				const { group, artifact } = coordinate(node, properties);
				const written = expand(childText(node, 'version') ?? '', properties);
				return { name: `${group}:${artifact}`, written };
			});
		const decided = (names: { name: string }[]): Contested =>
			joinContested(...names.map(({ name }) => groupsDecidedBy(name)));
		const exact = (written: string) => (pinOf(written).kind === 'version' ? written : undefined);

		const at = imports.findIndex(({ name }) => name === BOOT_BOM);
		if (parent && `${parent.group}:${parent.artifact}` === BOOT_PARENT) {
			const boot = exact(expand(parent.version, properties));
			if (!boot || at >= 0) return 'unclear';
			return { boot, inherited: true, contested: decided(imports) };
		}
		if (at >= 0) {
			const boot = exact(imports[at].written);
			if (!boot || inherited || unknownParent) return 'unclear';
			// 먼저 적은 BOM이 이긴다.
			return { boot, contested: decided(imports.slice(0, at)) };
		}
		return inherited && { ...inherited, contested: joinContested(inherited.contested, decided(imports)) };
	}

	/** 버전 없는 의존성에 붙일 것. 부트를 상위 POM으로 쓸 때만 속성으로 버전을 바꿀 수 있다. */
	function managedBy({ boot, properties, profiled }: Context): ManagedBy | undefined {
		if (!boot || boot === 'unclear') return undefined;
		const own: Record<string, string> = {};
		for (const [name, value] of boot.inherited ? properties : []) {
			const written = expand(value, properties);
			own[name] = pinOf(written).kind === 'version' ? written : '';
		}
		for (const name of profiled) own[name] = '';
		return { ...boot, properties: own };
	}

	/** 버전을 정하려고 가져온 POM 가운데 SETO의 대상인 것. 스프링 부트는 보통 여기에만 버전이 있다. */
	function platforms(pom: Pom, { properties }: Context): Declared[] {
		const imported = childrenOf(
			childOf(pom.project, 'dependencyManagement', 'dependencies'),
			'dependency'
		).filter((node) => childText(node, 'scope') === 'import');
		const nodes = [childOf(pom.project, 'parent'), ...imported].filter((node) => !!node);
		return nodes.flatMap((node) => {
			const { group, artifact } = coordinate(node, properties);
			const name = `${group}:${artifact}`;
			const written = expand(childText(node, 'version') ?? '', properties);
			if (!Object.hasOwn(mavenBoms, name) || !written) return [];
			return [{ source: 'maven' as const, name, written, pin: pinOf(written), file: pom.path }];
		});
	}

	function dependencies(pom: Pom, context: Context): Declared[] {
		const nodes = childrenOf(childOf(pom.project, 'dependencies'), 'dependency');
		const boot = managedBy(context);
		return nodes.flatMap((node) => {
			const { group, artifact } = coordinate(node, context.properties);
			const direct = childText(node, 'version');
			if (!group || !artifact || own.has(artifact) || direct === '${project.version}') return [];
			const name = `${group}:${artifact}`;
			const written = expand(
				direct ?? context.managed.get(name) ?? context.groups.get(group) ?? '',
				context.properties
			);
			return [
				{
					source: 'maven' as const,
					name,
					written: written || '-',
					pin: written ? pinOf(written) : open('managed'),
					file: pom.path,
					...(!written && boot ? { managedBy: boot } : {})
				}
			];
		});
	}

	return [...poms.values()].flatMap((pom) => {
		const context = contextOf(pom);
		return [...platforms(pom, context), ...dependencies(pom, context)];
	});
}
