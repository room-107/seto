import { describe, expect, it } from 'vitest';
import type { BomContents } from './bom.ts';
import { fillManaged } from './managed.ts';
import { readProject } from './project.ts';

const BOM: BomContents = new Map([
	['org.postgresql:postgresql', { version: '42.7.5', property: 'postgresql.version' }],
	['com.google.code.gson:gson', { version: '2.13.1', property: 'gson.version' }],
	[
		'com.fasterxml.jackson.datatype:jackson-datatype-jsr310',
		{ version: '2.19.0', property: 'jackson-bom.version', imported: 'same' }
	],
	[
		'org.junit.platform:junit-platform-launcher',
		{ version: '1.12.2', property: 'junit-jupiter.version', imported: 'other' }
	]
]);
const POSTGRES = 'org.postgresql:postgresql';
const GSON = 'com.google.code.gson:gson';
const JACKSON = 'com.fasterxml.jackson.datatype:jackson-datatype-jsr310';
const LAUNCHER = 'org.junit.platform:junit-platform-launcher';

/** 파일을 읽어 채운 뒤 의존성마다의 버전. 모르면 ?다. */
async function versionsOf(files: Record<string, string>, known = ['3.5.0']) {
	const { declared } = readProject(Object.entries(files).map(([path, text]) => ({ path, text })));
	const filled = await fillManaged(declared, async (boot) => {
		if (boot === 'down') throw new Error('503');
		return known.includes(boot) ? BOM : undefined;
	});
	expect(filled.every((item) => !('managedBy' in item))).toBe(true);
	return Object.fromEntries(
		filled
			.filter(({ name }) => BOM.has(name))
			.map(({ name, pin }) => [name, pin.kind === 'version' ? pin.version : '?'])
	);
}

const all = (version: string) => Object.fromEntries([...BOM.keys()].map((name) => [name, version]));
const plain = Object.fromEntries([...BOM].map(([name, { version }]) => [name, version]));

describe('Maven', () => {
	const dependency = (name: string, version = '', more = '') => {
		const [group, artifact] = name.split(':');
		const written = version && `<version>${version}</version>`;
		return `<dependency><groupId>${group}</groupId><artifactId>${artifact}</artifactId>${written}${more}</dependency>`;
	};
	const bom = (name: string, version = '1.0.0') =>
		dependency(name, version, '<type>pom</type><scope>import</scope>');
	const management = (...entries: string[]) =>
		`<dependencyManagement><dependencies>${entries.join('')}</dependencies></dependencyManagement>`;
	const parent = (version = '3.5.0') =>
		`<parent><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-parent</artifactId><version>${version}</version></parent>`;
	const boot = bom('org.springframework.boot:spring-boot-dependencies', '3.5.0');
	const CLOUD = 'org.springframework.cloud:spring-cloud-dependencies';
	const DEPENDENCIES = `<dependencies>${[...BOM.keys()].map((name) => dependency(name)).join('')}</dependencies>`;
	const pom = (body: string, artifact = 'app') =>
		`<project>${body}<artifactId>${artifact}</artifactId>${DEPENDENCIES}</project>`;
	const read = (body: string) => versionsOf({ 'pom.xml': pom(body) });

	it('부트를 상위 POM으로 쓰거나 BOM으로 가져오면 그 버전의 BOM으로 채운다', async () => {
		expect(await read(parent())).toEqual(plain);
		expect(await read(management(boot))).toEqual(plain);
	});

	it('부트가 없거나 그 버전의 자료를 받지 못하면 모르는 채로 둔다', async () => {
		expect(await read('')).toEqual(all('?'));
		expect(await read(parent('9.9.9'))).toEqual(all('?'));
		expect(await read(parent('down'))).toEqual(all('?'));
		expect(await read(parent('${revision}'))).toEqual(all('?'));
	});

	it('프로젝트가 바꾼 속성이 먼저고, 무엇으로 바뀌는지 모르는 것은 채우지 않는다', async () => {
		const properties = `<properties>
			<postgres>42.7.7</postgres><postgresql.version>\${postgres}</postgresql.version>
			<gson.version>\${missing}</gson.version>
			<jackson-bom.version>2.19.4</jackson-bom.version>
			<junit-jupiter.version>5.13.0</junit-jupiter.version>
		</properties>`;
		expect(await read(parent() + properties)).toEqual({
			[POSTGRES]: '42.7.7',
			[GSON]: '?',
			[JACKSON]: '2.19.4',
			[LAUNCHER]: '?'
		});
		// BOM으로 가져오기만 하면 속성으로 바꿀 수 없다.
		expect(await read(properties + management(boot))).toEqual(plain);
	});

	it('프로필이 바꿀 수 있는 버전은 채우지 않는다', async () => {
		const profile = (body: string) => `<profiles><profile>${body}</profile></profiles>`;
		const properties = profile('<properties><gson.version>2.0</gson.version></properties>');
		expect(await read(parent() + properties)).toEqual({ ...plain, [GSON]: '?' });
		expect(await read(parent() + profile(management(dependency(GSON, '2.0'))))).toEqual(all('?'));
	});

	it('dependencyManagement에 직접 적은 버전이 먼저다', async () => {
		expect(await read(parent() + management(dependency(GSON, '2.10')))).toEqual({
			...plain,
			[GSON]: '2.10'
		});
	});

	it('함께 가져온 BOM이 먼저 정할 수 있는 것은 채우지 않는다', async () => {
		// 상위 POM으로 쓰면 부트가 직접 적은 것은 언제나 먼저다.
		expect(await read(parent() + management(bom('com.example:bom')))).toEqual({
			...plain,
			[JACKSON]: '?',
			[LAUNCHER]: '?'
		});
		expect(await read(parent() + management(bom(CLOUD)))).toEqual(plain);
		// 가져온 것끼리는 먼저 적은 것이 이긴다.
		expect(await read(management(boot, bom('com.example:bom')))).toEqual(plain);
		expect(await read(management(bom('com.example:bom'), boot))).toEqual(all('?'));
		expect(await read(management(bom(CLOUD), boot))).toEqual({ ...plain, [GSON]: '?' });
	});

	it('받은 파일에 있는 상위 POM의 부트와 속성을 물려받는다', async () => {
		const above = (body: string) =>
			`<project>${body}<groupId>shop</groupId><artifactId>root</artifactId><version>1</version></project>`;
		const child = pom('<parent><groupId>shop</groupId><artifactId>root</artifactId><version>1</version></parent>', 'api');
		const properties = '<properties><gson.version>2.11</gson.version></properties>';
		expect(await versionsOf({ 'pom.xml': above(parent() + properties), 'api/pom.xml': child })).toEqual({
			...plain,
			[GSON]: '2.11'
		});
		// 회사의 상위 POM처럼 받은 파일에 없으면 거기서 정한 것을 모른다.
		expect(await versionsOf({ 'api/pom.xml': child.replace('</parent>', `</parent>${management(boot)}`) })).toEqual(all('?'));
	});
});

describe('Gradle', () => {
	const PLUGINS = `plugins {
	id 'org.springframework.boot' version '3.5.0'
	id 'io.spring.dependency-management' version '1.1.7'
}
`;
	const DEPENDENCIES = `dependencies {
${[...BOM.keys()].map((name) => `	implementation '${name}'`).join('\n')}
}
`;
	const read = (more: string, plugins = PLUGINS, files: Record<string, string> = {}) =>
		versionsOf({ 'build.gradle': plugins + more + DEPENDENCIES, ...files });

	it('부트 플러그인이나 platform의 버전으로 채운다', async () => {
		expect(await read('')).toEqual(plain);
		const platform = "dependencies { \n implementation platform('org.springframework.boot:spring-boot-dependencies:3.5.0')\n}\n";
		expect(await read(platform, '')).toEqual(plain);
		expect(await read('', '')).toEqual(all('?'));
	});

	it('부트의 버전이 둘이면 채우지 않는다', async () => {
		const other = PLUGINS.replace('3.5.0', '3.4.0');
		expect(await read('', PLUGINS, { 'old/build.gradle': other })).toEqual(all('?'));
	});

	it('프로젝트가 바꾼 속성이 먼저고, 식으로 적은 것은 채우지 않는다', async () => {
		const own = "ext['postgresql.version'] = '42.7.7'\next['gson.version'] = \"${gsonVersion}\"\n";
		const properties = { 'gradle.properties': 'jackson-bom.version=2.19.4\n' };
		expect(await read(own, PLUGINS, properties)).toEqual({
			...plain,
			[POSTGRES]: '42.7.7',
			[GSON]: '?',
			[JACKSON]: '2.19.4'
		});
		// 의존성 관리 플러그인이 없으면 속성이 통하지 않는다. 뜻을 알 수 없어 채우지 않는다.
		const withoutPlugin = PLUGINS.replace(/.*dependency-management.*\n/, '');
		expect(await read(own, withoutPlugin)).toEqual({ ...plain, [POSTGRES]: '?', [GSON]: '?' });
	});

	it('다른 BOM이나 따로 정한 버전이 있으면 그것이 정할 수 있는 것은 채우지 않는다', async () => {
		const imports = (line: string) => `dependencyManagement {\n${line}\n}\n`;
		const cloud = 'mavenBom "org.springframework.cloud:spring-cloud-dependencies:${cloudVersion}"';
		expect(await read(imports(cloud))).toEqual({ ...plain, [GSON]: '?' });
		expect(await read(imports("mavenBom 'com.example:bom:1.0'"))).toEqual(all('?'));
		expect(await read(imports('mavenBom libs.example.bom'))).toEqual(all('?'));
		expect(await read(imports(`dependency '${GSON}:2.10'`))).toEqual({ ...plain, [GSON]: '?' });
		expect(await read('configurations.all { resolutionStrategy { } }\n')).toEqual(all('?'));
	});

	it('버전 카탈로그에 버전 없이 적힌 것도 채운다', async () => {
		const catalog = `[libraries]\ngson = { module = "${GSON}" }\n[plugins]\nboot = { id = "org.springframework.boot", version = "3.5.0" }\n`;
		const script = { 'build.gradle.kts': 'dependencies {\n\timplementation(libs.gson)\n}\n' };
		expect(await versionsOf({ 'gradle/libs.versions.toml': catalog, ...script })).toEqual({ [GSON]: '2.13.1' });
		// 스크립트를 보지 못하면 다른 것이 정했는지 모른다.
		expect(await versionsOf({ 'gradle/libs.versions.toml': catalog })).toEqual({ [GSON]: '?' });
	});
});
