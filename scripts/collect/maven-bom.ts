import { childOf, childText, childrenOf, parseXml, type XmlNode } from '#lib/stack/parse.ts';
import type { BomContents, ManagedVersion } from '#lib/stack/bom.ts';
import { expand } from '#lib/stack/readers/maven.ts';

/**
 * Maven의 BOM이 정하는 의존성 버전을 Maven과 같은 순서로 푼다.
 * 1. 상위 POM의 속성과 dependencyManagement를 물려받는다. 아래 POM의 값이 먼저다
 * 2. 속성을 값으로 바꾼다
 * 3. 가져온 BOM(import)을 같은 방법으로 풀어 더한다. 직접 적은 것이 먼저고, 그다음은 적힌 순서다
 * https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html
 */

export type Coordinate = { group: string; artifact: string; version: string };

/** POM의 내용. 그 POM이 저장소에 없으면 undefined고, 답을 받지 못하면 실패한다. */
export type LoadPom = (coordinate: Coordinate) => Promise<string | undefined>;

export type ResolvedBom = {
	managed: BomContents;
	/** 버전을 풀지 못해 뺀 의존성과, 저장소에 없는 BOM. 추측해 채우지 않는다. */
	unresolved: string[];
};

type Model = { properties: Map<string, string>; managed: XmlNode[] };

type Entry = ManagedVersion & { name: string; plain: boolean; import: boolean };

const MAX_DEPTH = 12;

const managedVersion = ({ version, property }: Entry): ManagedVersion => ({
	version,
	...(property ? { property } : {})
});

const nameOf = ({ group, artifact }: Pick<Coordinate, 'group' | 'artifact'>) =>
	`${group}:${artifact}`;

export const pomPath = ({ group, artifact, version }: Coordinate): string =>
	`${group.replaceAll('.', '/')}/${artifact}/${version}/${artifact}-${version}.pom`;

function createReader(load: LoadPom) {
	const projects = new Map<string, Promise<XmlNode | undefined>>();
	return (coordinate: Coordinate): Promise<XmlNode | undefined> => {
		const path = pomPath(coordinate);
		const found = projects.get(path);
		if (found) return found;
		const reading = load(coordinate).then((text) => {
			if (text === undefined) return undefined;
			const project = childOf(parseXml(text), 'project');
			if (!project) throw new Error(`POM을 읽지 못했다: ${path}`);
			return project;
		});
		projects.set(path, reading);
		return reading;
	};
}

const parentOf = (project: XmlNode): Coordinate | undefined => {
	const parent = childOf(project, 'parent');
	return (
		parent && {
			group: childText(parent, 'groupId') ?? '',
			artifact: childText(parent, 'artifactId') ?? '',
			version: childText(parent, 'version') ?? ''
		}
	);
};

/**
 * 아무 설정 없이 켜지는 프로필. JDK나 파일에 따라 켜지는 것은 쓰는 쪽의 환경마다 달라 보지 않는다.
 * Infinispan의 BOM은 의존성 일부를 이런 프로필에 적는다.
 */
function activeProfiles(project: XmlNode): XmlNode[] {
	const profiles = childrenOf(childOf(project, 'profiles'), 'profile');
	const withoutProperty = profiles.filter((profile) => {
		const property = childOf(profile, 'activation', 'property');
		return [childText(property, 'name'), childText(property, 'value')].some((text) =>
			text?.startsWith('!')
		);
	});
	return withoutProperty.length
		? withoutProperty
		: profiles.filter((profile) => childText(profile, 'activation', 'activeByDefault') === 'true');
}

/** 한 번 받은 POM은 다시 받지 않는다. 여러 BOM을 풀 때 하나를 같이 쓴다. */
export function createBomResolver(load: LoadPom) {
	const read = createReader(load);

	/** 상위 POM까지 합친 내용. 저장소에 없는 POM이 섞이면 undefined다. */
	async function modelOf(coordinate: Coordinate, depth = 0): Promise<Model | undefined> {
		const project = depth < MAX_DEPTH ? await read(coordinate) : undefined;
		if (!project) return undefined;
		const parent = parentOf(project);
		const above = parent && (await modelOf(parent, depth + 1));
		if (parent && !above) return undefined;

		// 프로필에 적은 값이 본문보다 먼저다.
		const profiles = activeProfiles(project);
		const properties = new Map(above?.properties);
		for (const part of [project, ...profiles]) {
			for (const node of childOf(part, 'properties')?.children ?? []) {
				properties.set(node.name, node.text.trim());
			}
		}
		const own: Record<string, string> = {
			groupId: childText(project, 'groupId') ?? parent?.group ?? '',
			artifactId: coordinate.artifact,
			version: childText(project, 'version') ?? parent?.version ?? '',
			'parent.groupId': parent?.group ?? '',
			'parent.version': parent?.version ?? ''
		};
		for (const [name, value] of Object.entries(own)) {
			for (const prefix of ['project.', 'pom.']) properties.set(prefix + name, value);
		}
		// `${version}`은 옛 POM이 project.version 대신 쓰던 이름이다.
		if (!properties.has('version')) properties.set('version', own.version);

		return {
			properties,
			managed: [
				...[...profiles, project].flatMap((part) =>
					childrenOf(childOf(part, 'dependencyManagement', 'dependencies'), 'dependency')
				),
				...(above?.managed ?? [])
			]
		};
	}

	function entriesOf({ properties, managed }: Model): Entry[] {
		return managed.map((node) => {
			const text = (name: string) => expand(childText(node, name) ?? '', properties);
			const type = text('type') || 'jar';
			const property = /^\$\{((?!project\.|pom\.)[^${}]+)\}$/.exec(childText(node, 'version') ?? '')?.[1];
			return {
				name: nameOf({ group: text('groupId'), artifact: text('artifactId') }),
				version: text('version'),
				...(property ? { property } : {}),
				plain: type === 'jar' && !text('classifier'),
				import: type === 'pom' && text('scope') === 'import'
			};
		});
	}

	async function resolve(coordinate: Coordinate, trail: string[] = []): Promise<ResolvedBom> {
		const unresolved = new Set<string>();
		const managed: BomContents = new Map();
		const at = `${nameOf(coordinate)}:${coordinate.version}`;
		const model = trail.includes(at) ? undefined : await modelOf(coordinate);
		if (!model) return { managed, unresolved: [at] };

		const entries = entriesOf(model);
		const isKnown = ({ name, version }: Entry) => version !== '' && !`${name}${version}`.includes('${');
		// 같은 이름을 실행 환경(classifier)마다 따로 적은 것은 보통의 jar를 먼저 본다.
		const direct = entries.filter((entry) => !entry.import);
		for (const entry of [...direct.filter(({ plain }) => plain), ...direct]) {
			if (managed.has(entry.name)) continue;
			if (isKnown(entry)) managed.set(entry.name, managedVersion(entry));
			else unresolved.add(entry.name);
		}
		const imported = await Promise.all(
			entries
				.filter((entry) => entry.import)
				.map(async (entry): Promise<ResolvedBom> => {
					if (!isKnown(entry)) return { managed: new Map(), unresolved: [entry.name] };
					const [group, artifact] = entry.name.split(':');
					const bom = await resolve({ group, artifact, version: entry.version }, [...trail, at]);
					// 속성은 이 POM의 것만 남긴다. 가져온 BOM 안의 속성은 이 BOM을 쓰는 프로젝트가 바꾸지 못한다.
					const { property } = entry;
					for (const [name, { version }] of bom.managed) {
						bom.managed.set(name, {
							version,
							...(property ? { property } : {}),
							imported: version === entry.version ? 'same' : 'other'
						});
					}
					return bom;
				})
		);
		for (const bom of imported) {
			for (const [name, version] of bom.managed) {
				// 직접 적은 버전을 풀지 못한 것은 BOM의 버전으로 대신하지 않는다.
				if (!managed.has(name) && !unresolved.has(name)) managed.set(name, version);
			}
			for (const name of bom.unresolved) if (!managed.has(name)) unresolved.add(name);
		}
		return { managed, unresolved: [...unresolved] };
	}

	return (coordinate: Coordinate): Promise<ResolvedBom> => resolve(coordinate);
}
