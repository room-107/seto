import { describe, expect, it } from 'vitest';
import { createBomResolver, pomPath } from './maven-bom.ts';

type Dependency = [name: string, version: string, more?: string];

const dependencies = (list: Dependency[]) =>
	`<dependencyManagement><dependencies>${list
		.map(([name, version, more = '']) => {
			const [group, artifact] = name.split(':');
			return `<dependency><groupId>${group}</groupId><artifactId>${artifact}</artifactId><version>${version}</version>${more}</dependency>`;
		})
		.join('')}</dependencies></dependencyManagement>`;

const IMPORT = '<type>pom</type><scope>import</scope>';
const properties = (values: Record<string, string>) =>
	`<properties>${Object.entries(values)
		.map(([name, value]) => `<${name}>${value}</${name}>`)
		.join('')}</properties>`;
const parent = (artifact: string, version: string) =>
	`<parent><groupId>org.example</groupId><artifactId>${artifact}</artifactId><version>${version}</version></parent>`;

/** 저장소에 `아티팩트:버전`마다 이 내용의 POM이 있는 것처럼 푼다. */
function resolve(poms: Record<string, string>, target = 'bom:1.0') {
	const files = new Map(
		Object.entries(poms).map(([key, body]) => {
			const [artifact, version] = key.split(':');
			return [
				pomPath({ group: 'org.example', artifact, version }),
				`<project><groupId>org.example</groupId><artifactId>${artifact}</artifactId><version>${version}</version>${body}</project>`
			];
		})
	);
	const [artifact, version] = target.split(':');
	return createBomResolver(async (coordinate) => files.get(pomPath(coordinate)))({
		group: 'org.example',
		artifact,
		version
	});
}

describe('createBomResolver', () => {
	it('속성을 값으로 바꾸고, 어느 속성이었는지 남긴다', async () => {
		const { managed, unresolved } = await resolve({
			'bom:1.0':
				properties({ 'lib.version': '${lib.line}.3', 'lib.line': '2.1' }) +
				dependencies([
					['a:lib', '${lib.version}'],
					['a:fixed', '7'],
					['a:own', '${project.version}']
				])
		});
		expect(Object.fromEntries(managed)).toEqual({
			'a:lib': { version: '2.1.3', property: 'lib.version' },
			'a:fixed': { version: '7' },
			'a:own': { version: '1.0' }
		});
		expect(unresolved).toEqual([]);
	});

	it('상위 POM의 의존성을 물려받고, 아래에서 바꾼 속성을 쓴다', async () => {
		const { managed } = await resolve({
			'bom:1.0': parent('base', '5') + properties({ 'lib.version': '2' }),
			'base:5':
				properties({ 'lib.version': '1' }) +
				dependencies([
					['a:lib', '${lib.version}'],
					['a:base', '${project.parent.version}-${project.version}']
				])
		});
		expect(managed.get('a:lib')?.version).toBe('2');
		// project는 물려받은 쪽의 POM이다.
		expect(managed.get('a:base')?.version).toBe('5-1.0');
	});

	it('가져온 BOM은 자기 속성으로 풀고, 직접 적은 것과 먼저 적힌 BOM이 이긴다', async () => {
		const { managed } = await resolve({
			'bom:1.0':
				properties({ 'lib.version': '9', 'first.version': '1' }) +
				dependencies([
					['org.example:first', '${first.version}', IMPORT],
					['org.example:second', '1', IMPORT],
					['a:direct', '3']
				]),
			'first:1':
				properties({ 'lib.version': '4' }) +
				dependencies([
					['a:lib', '${lib.version}'],
					['a:aligned', '${project.version}'],
					['a:direct', '1'],
					['org.example:nested', '1', IMPORT]
				]),
			'second:1': dependencies([
				['a:lib', '5'],
				['a:second', '6']
			]),
			'nested:1': dependencies([['a:nested', '8']])
		});
		expect(Object.fromEntries(managed)).toEqual({
			'a:direct': { version: '3' },
			'a:aligned': { version: '1', property: 'first.version', imported: 'same' },
			'a:lib': { version: '4', property: 'first.version', imported: 'other' },
			'a:nested': { version: '8', property: 'first.version', imported: 'other' },
			'a:second': { version: '6', imported: 'other' }
		});
	});

	it('설정 없이 켜지는 프로필만 읽는다', async () => {
		const profile = (activation: string, name: string) =>
			`<profile><activation>${activation}</activation>${dependencies([[name, '1']])}</profile>`;
		const byDefault = profile('<activeByDefault>true</activeByDefault>', 'a:default');
		const jdk = profile('<jdk>[9,)</jdk>', 'a:jdk');
		const negated = profile(
			'<property><name>release-mode</name><value>!downstream</value></property>',
			'a:negated'
		);
		const names = async (profiles: string) => [
			...(await resolve({ 'bom:1.0': `<profiles>${profiles}</profiles>` })).managed.keys()
		];
		expect(await names(byDefault + jdk)).toEqual(['a:default']);
		// 다른 프로필이 켜지면 activeByDefault는 꺼진다.
		expect(await names(byDefault + negated)).toEqual(['a:negated']);
	});

	it('풀지 못한 속성과 없는 BOM은 빼고 이름을 남긴다', async () => {
		const { managed, unresolved } = await resolve({
			'bom:1.0': dependencies([
				['a:lib', '${missing}'],
				['a:known', '1'],
				['org.example:gone', '3', IMPORT],
				['org.example:other', '1', IMPORT]
			]),
			// 직접 적은 버전을 모르면 다른 BOM의 버전으로 대신하지 않는다.
			'other:1': dependencies([['a:lib', '2']])
		});
		expect([...managed.keys()]).toEqual(['a:known']);
		expect(unresolved.toSorted()).toEqual(['a:lib', 'org.example:gone:3']);
	});

	it('실행 환경마다 따로 적은 버전은 보통의 jar를 쓴다', async () => {
		const { managed } = await resolve({
			'bom:1.0': dependencies([
				['a:lib', '1-linux', '<classifier>linux</classifier>'],
				['a:lib', '1'],
				['a:lib', '1-tests', '<type>test-jar</type>']
			])
		});
		expect(managed.get('a:lib')?.version).toBe('1');
	});

	it('답을 받지 못하면 없는 것으로 치지 않고 실패한다', async () => {
		const failing = createBomResolver(async () => {
			throw new Error('503');
		});
		await expect(failing({ group: 'a', artifact: 'b', version: '1' })).rejects.toThrow('503');
	});
});
