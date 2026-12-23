import { describe, expect, it } from 'vitest';
import { readProject } from './project.ts';
import type { Pin } from './types.ts';

const show = (pin: Pin): string => {
	if (pin.kind === 'version') return pin.version;
	if (pin.kind === 'tag') return `tag:${pin.tag}`;
	return pin.detail === undefined ? `?${pin.reason}` : `?${pin.reason}(${pin.detail})`;
};

const readAll = (files: Record<string, string>) =>
	readProject(Object.entries(files).map(([path, text]) => ({ path, text })));

/** 파일을 읽은 결과를 `이름 버전`으로 늘어놓는다. 버전을 정하지 못하면 `?까닭`이다. */
const read = (files: Record<string, string>) =>
	readAll(files).declared.map(({ name, pin }) => `${name} ${show(pin)}`);

describe('npm', () => {
	const manifest = JSON.stringify({
		name: 'shop',
		dependencies: { next: '^15.1.0', react: '19.0.0', axios: 'latest' },
		devDependencies: { typescript: '~5.7.2' },
		peerDependencies: { vue: '^3.0.0' }
	});

	it('잠금 파일이 없으면 정확한 버전만 읽고 범위는 남겨 둔다', () => {
		expect(read({ 'package.json': manifest })).toEqual([
			'next ?range',
			'react 19.0.0',
			'axios ?floating(latest)',
			'typescript ?range'
		]);
	});

	it('package-lock.json의 버전을 쓰고 딸려 온 패키지는 세지 않는다', () => {
		const lock = JSON.stringify({
			lockfileVersion: 3,
			packages: {
				'': { dependencies: { next: '^15.1.0' } },
				'node_modules/next': { version: '15.1.2' },
				'node_modules/react': { version: '19.0.0' },
				'node_modules/axios': { version: '1.7.9' },
				'node_modules/typescript': { version: '5.7.3' },
				'node_modules/postcss': { version: '8.4.31' }
			}
		});
		expect(read({ 'package.json': manifest, 'package-lock.json': lock })).toEqual([
			'next 15.1.2',
			'react 19.0.0',
			'axios 1.7.9',
			'typescript 5.7.3'
		]);
	});

	it('작업 공간은 가장 가까운 node_modules의 버전을 쓰고 자기 패키지는 뺀다', () => {
		const files = {
			'package.json': JSON.stringify({ name: 'root', workspaces: ['apps/*', 'libs/*'] }),
			'apps/web/package.json': JSON.stringify({
				name: 'web',
				dependencies: { react: '^18.0.0', '@shop/ui': '*' }
			}),
			'libs/ui/package.json': JSON.stringify({
				name: '@shop/ui',
				dependencies: { react: '^19.0.0' }
			}),
			'package-lock.json': JSON.stringify({
				lockfileVersion: 3,
				packages: {
					'': {},
					'apps/web': {},
					'libs/ui': {},
					'node_modules/@shop/ui': { link: true, resolved: 'libs/ui' },
					'node_modules/react': { version: '19.0.0' },
					'apps/web/node_modules/react': { version: '18.3.1' }
				}
			})
		};
		expect(read(files)).toEqual(['react 18.3.1', 'react 19.0.0']);
	});

	it('잠금 파일이 관리하지 않는 폴더에는 그 버전을 쓰지 않는다', () => {
		const files = {
			'package-lock.json': JSON.stringify({
				lockfileVersion: 3,
				packages: { '': {}, 'node_modules/react': { version: '19.0.0' } }
			}),
			'examples/old/package.json': JSON.stringify({ dependencies: { react: '^17.0.0' } })
		};
		expect(read(files)).toEqual(['react ?range']);
	});

	it.each([
		[
			'9판',
			`lockfileVersion: '9.0'
importers:
  .:
    dependencies:
      next:
        specifier: ^15.1.0
        version: 15.1.2(react-dom@19.0.0(react@19.0.0))(react@19.0.0)
packages:
  'broken: [`
		],
		[
			'pnpm 자신의 잠금 문서가 앞에 있는 판',
			`---
lockfileVersion: '9.0'
importers:
  .:
    packageManagerDependencies:
      pnpm:
        specifier: 12.0.0
        version: 12.0.0
---
lockfileVersion: '9.0'
importers:
  .:
    dependencies:
      next:
        specifier: ^15.1.0
        version: 15.1.2
`
		],
		[
			'5판',
			`lockfileVersion: 5.4
specifiers:
  next: ^15.1.0
dependencies:
  next: 15.1.2_react@19.0.0
`
		]
	])('pnpm-lock.yaml %s', (_name, lock) => {
		const files = {
			'package.json': JSON.stringify({ dependencies: { next: '^15.1.0' } }),
			'pnpm-lock.yaml': lock
		};
		expect(read(files)).toEqual(['next 15.1.2']);
	});

	it.each([
		[
			'1판',
			`# yarn lockfile v1\n\nnext@^15.0.0, next@^15.1.0:\n  version "15.1.2"\n  resolved "https://x"\n`
		],
		[
			'베리',
			`__metadata:\n  version: 8\n\n"next@npm:^15.1.0":\n  version: 15.1.2\n  resolution: "next@npm:15.1.2"\n`
		]
	])('yarn.lock %s', (_name, lock) => {
		const files = {
			'package.json': JSON.stringify({ dependencies: { next: '^15.1.0' } }),
			'yarn.lock': lock
		};
		expect(read(files)).toEqual(['next 15.1.2']);
	});

	it('다른 이름으로 설치한 패키지는 진짜 이름으로, 저장소에서 바로 받는 것은 버전 없이 읽는다', () => {
		const dependencies = {
			vite: 'npm:rolldown-vite@7.1.0',
			express: 'expressjs/express#master',
			local: 'file:../local',
			shared: 'workspace:*'
		};
		expect(read({ 'package.json': JSON.stringify({ dependencies }) })).toEqual([
			'rolldown-vite 7.1.0',
			'express ?direct'
		]);
	});
});

describe('Maven', () => {
	const pom = (body: string) => `<?xml version="1.0"?>\n<project>\n${body}\n</project>`;

	it('속성과 상위 POM의 dependencyManagement로 버전을 정한다', () => {
		const files = {
			'pom.xml': pom(`<groupId>shop</groupId><artifactId>parent</artifactId><version>1</version>
				<properties><jackson.version>2.18.2</jackson.version></properties>
				<dependencyManagement><dependencies>
					<dependency><groupId>com.fasterxml.jackson.core</groupId><artifactId>jackson-databind</artifactId><version>\${jackson.version}</version></dependency>
				</dependencies></dependencyManagement>`),
			'api/pom.xml':
				pom(`<parent><groupId>shop</groupId><artifactId>parent</artifactId><version>1</version></parent>
				<artifactId>api</artifactId>
				<dependencies>
					<!-- <dependency><groupId>old</groupId><artifactId>old</artifactId></dependency> -->
					<dependency><groupId>com.fasterxml.jackson.core</groupId><artifactId>jackson-databind</artifactId></dependency>
					<dependency><groupId>com.h2database</groupId><artifactId>h2</artifactId></dependency>
					<dependency><groupId>org.apache.logging.log4j</groupId><artifactId>log4j-core</artifactId><version>\${log4j.version}</version></dependency>
				</dependencies>`)
		};
		expect(read(files)).toEqual([
			'com.fasterxml.jackson.core:jackson-databind 2.18.2',
			'com.h2database:h2 ?managed',
			'org.apache.logging.log4j:log4j-core ?variable(log4j.version)'
		]);
	});

	it('스프링 부트를 상위로 두면 같은 그룹의 스타터만 그 버전으로 읽는다', () => {
		const text =
			pom(`<parent><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-parent</artifactId><version>3.4.1</version></parent>
			<artifactId>app</artifactId>
			<dependencies>
				<dependency><groupId>org.springframework.boot</groupId><artifactId>spring-boot-starter-web</artifactId></dependency>
				<dependency><groupId>org.postgresql</groupId><artifactId>postgresql</artifactId></dependency>
			</dependencies>`);
		expect(read({ 'pom.xml': text })).toEqual([
			'org.springframework.boot:spring-boot-starter-parent 3.4.1',
			'org.springframework.boot:spring-boot-starter-web 3.4.1',
			'org.postgresql:postgresql ?managed'
		]);
	});
});

describe('Gradle', () => {
	it('흔한 표기를 읽고 식으로 적힌 버전은 남겨 둔다', () => {
		const files = {
			'gradle.properties': 'nettyVersion=4.1.115.Final\n',
			'build.gradle': `plugins {
	id 'java'
	id 'org.springframework.boot' version '3.4.1'
}
ext { set('jjwtVersion', "0.12.6") }
def poi = '5.3.0'
dependencies {
	implementation 'org.springframework.boot:spring-boot-starter-web'
	implementation "org.apache.poi:poi:$poi"
	implementation "io.netty:netty-all:\${nettyVersion}"
	implementation group: 'com.google.guava', name: 'guava', version: '33.4.0-jre'
	// implementation 'com.example:old:1.0'
	implementation "com.example:made:\${compute()}"
	implementation 'org.apache.commons:commons-lang3:3.+'
	implementation project(':core')
	runtimeOnly 'com.h2database:h2'
}`
		};
		expect(read(files).toSorted()).toEqual(
			[
				'org.springframework.boot:spring-boot-dependencies 3.4.1',
				'org.springframework.boot:spring-boot-starter-web 3.4.1',
				'org.apache.poi:poi 5.3.0',
				'io.netty:netty-all 4.1.115.Final',
				'com.google.guava:guava 33.4.0-jre',
				'com.example:made ?variable(compute())',
				'org.apache.commons:commons-lang3 ?range',
				'com.h2database:h2 ?managed'
			].toSorted()
		);
	});

	it('코틀린 스크립트와 버전 카탈로그', () => {
		const files = {
			'gradle/libs.versions.toml': `[versions]
okhttp = "4.12.0"
[libraries]
okhttp = { module = "com.squareup.okhttp3:okhttp", version.ref = "okhttp" }
gson = "com.google.code.gson:gson:2.11.0"
guava = { group = "com.google.guava", name = "guava", version = { strictly = "33.4.0-jre" } }
`,
			'build.gradle.kts': `dependencies {
	implementation(libs.okhttp)
	implementation("org.apache.commons:commons-text:1.12.0")
}`
		};
		expect(read(files)).toEqual([
			'com.squareup.okhttp3:okhttp 4.12.0',
			'com.google.code.gson:gson 2.11.0',
			'com.google.guava:guava 33.4.0-jre',
			'org.apache.commons:commons-text 1.12.0'
		]);
	});
});

describe('Python', () => {
	it('requirements.txt에서 ==만 정해진 버전으로 읽는다', () => {
		const text = `# 주석
-r base.txt
--index-url https://example.com/simple
Django==4.2.16  # LTS
requests[socks] >= 2.31, <3
flask
urllib3==2.2.3 ; python_version >= "3.8" \\
    --hash=sha256:abc
numpy==1.26.*
mylib @ git+https://github.com/me/mylib.git
`;
		expect(read({ 'requirements.txt': text })).toEqual([
			'Django 4.2.16',
			'requests ?range',
			'flask ?missing',
			'urllib3 2.2.3',
			'numpy ?range',
			'mylib ?direct'
		]);
	});

	it('pip-compile이 만든 파일에서는 직접 적은 것만 센다', () => {
		const text = `# This file is autogenerated by pip-compile
django==4.2.16
    # via -r requirements.in
sqlparse==0.5.1
    # via django
`;
		expect(read({ 'requirements.txt': text })).toEqual(['django 4.2.16']);
	});

	it('pyproject.toml과 uv.lock', () => {
		const files = {
			'pyproject.toml': `[project]
name = "api"
requires-python = ">=3.12"
dependencies = ["fastapi>=0.115", "Jinja2==3.1.4"]
[dependency-groups]
dev = ["pytest>=8"]
`,
			'uv.lock': `[[package]]
name = "fastapi"
version = "0.115.6"
[[package]]
name = "jinja2"
version = "3.1.4"
[[package]]
name = "starlette"
version = "0.41.3"
`
		};
		expect(read(files)).toEqual(['fastapi 0.115.6', 'Jinja2 3.1.4', 'pytest ?range']);
	});

	it('Poetry의 python 항목은 스택이 아니다', () => {
		const files = {
			'pyproject.toml': `[tool.poetry.dependencies]
python = "^3.12"
django = "^4.2"
celery = { version = "^5.4", extras = ["redis"] }
[tool.poetry.group.dev.dependencies]
pytest = "8.3.4"
`,
			'poetry.lock': `[[package]]\nname = "django"\nversion = "4.2.16"\n\n[[package]]\nname = "celery"\nversion = "5.4.0"\n`
		};
		expect(read(files)).toEqual(['django 4.2.16', 'celery 5.4.0', 'pytest 8.3.4']);
	});
});

describe('Go, PHP, Ruby, Rust, .NET', () => {
	it('go.mod의 직접 의존성', () => {
		const text = `module example.com/app

go 1.23

require (
	github.com/gin-gonic/gin v1.10.0
	golang.org/x/net v0.33.0 // indirect
)
require github.com/docker/docker v24.0.7+incompatible

replace github.com/gin-gonic/gin => github.com/gin-gonic/gin v1.9.0
`;
		expect(read({ 'go.mod': text })).toEqual([
			'github.com/gin-gonic/gin v1.9.0',
			'github.com/docker/docker v24.0.7+incompatible'
		]);
	});

	it('composer.json과 composer.lock', () => {
		const files = {
			'composer.json': JSON.stringify({
				require: {
					php: '^8.2',
					'ext-json': '*',
					'laravel/framework': '^11.0',
					'guzzlehttp/guzzle': '^7.8'
				}
			}),
			'composer.lock': JSON.stringify({
				packages: [{ name: 'laravel/framework', version: 'v11.36.1' }]
			})
		};
		expect(read(files)).toEqual(['laravel/framework v11.36.1', 'guzzlehttp/guzzle ?range']);
	});

	it('Gemfile과 Gemfile.lock', () => {
		const files = {
			Gemfile: `source 'https://rubygems.org'\nruby '3.3.6'\ngem 'rails', '~> 7.1'\ngem "puma"\n# gem 'old'\n`,
			'Gemfile.lock': `GEM
  remote: https://rubygems.org/
  specs:
    nokogiri (1.16.7-x86_64-linux)
    puma (6.4.3)
    rails (7.1.5)
      actionpack (= 7.1.5)

DEPENDENCIES
  puma
  rails (~> 7.1)
`
		};
		expect(read(files)).toEqual(expect.arrayContaining(['rails 7.1.5', 'puma 6.4.3']));
		expect(read(files).join()).not.toMatch(/nokogiri|actionpack|old/);
	});

	it('Cargo.toml과 Cargo.lock', () => {
		const files = {
			'Cargo.toml': `[package]\nname = "app"\n[dependencies]\ntokio = { version = "1", features = ["full"] }\nserde = "1.0"\nlocal = { path = "../local" }\n`,
			'Cargo.lock': `[[package]]\nname = "tokio"\nversion = "1.42.0"\n\n[[package]]\nname = "mio"\nversion = "1.0.3"\n`
		};
		expect(read(files)).toEqual(['tokio 1.42.0', 'serde ?range']);
	});

	it('csproj와 중앙 버전 파일', () => {
		const files = {
			'Directory.Packages.props': `<Project><ItemGroup><PackageVersion Include="Serilog" Version="4.2.0" /></ItemGroup></Project>`,
			'src/App/App.csproj': `<Project Sdk="Microsoft.NET.Sdk"><ItemGroup>
				<PackageReference Include="Newtonsoft.Json" Version="13.0.1" />
				<PackageReference Include="Serilog" />
				<PackageReference Include="Dapper"><Version>2.1.*</Version></PackageReference>
			</ItemGroup></Project>`
		};
		expect(read(files)).toEqual(['Newtonsoft.Json 13.0.1', 'Serilog 4.2.0', 'Dapper ?range']);
	});
});

describe('Docker', () => {
	it('컴포즈의 이미지를 태그째 읽고, 직접 빌드하는 서비스는 뺀다', () => {
		const text = `x-common: &common
  restart: always
services:
  db:
    <<: *common
    image: "postgres:16.1-alpine"
    healthcheck:
      test: [
        "CMD", "pg_isready"
      ]
  cache:
    image: docker.io/library/redis
  proxy:
    image: nginx@sha256:0123456789abcdef
  queue:
    image: bitnami/kafka:\${KAFKA_VERSION:-3.7.0}
  search:
    image: opensearchproject/opensearch:\${SEARCH_VERSION}
  inside:
    image: registry.example.com:5000/team/postgres:16.1
  app:
    build: .
    image: shop/app:1.0
`;
		expect(read({ 'docker-compose.yml': text })).toEqual([
			'postgres tag:16.1-alpine',
			'redis ?floating(latest)',
			'nginx ?digest',
			'bitnami/kafka tag:3.7.0',
			'opensearchproject/opensearch ?variable(SEARCH_VERSION)',
			'registry.example.com:5000/team/postgres ?registry'
		]);
	});

	it('Dockerfile의 ARG 기본값과 단계 이름을 푼다', () => {
		const text = `# syntax=docker/dockerfile:1
ARG NODE_VERSION=22.11.0
ARG DEVICE=cpu
ARG PYTHON
FROM --platform=$BUILDPLATFORM node:\${NODE_VERSION}-alpine AS build
RUN <<EOF
FROM fake:1
EOF
FROM python:\${PYTHON}
FROM golang:1.23.4 AS base-cpu
FROM base-\${DEVICE} AS chosen
FROM build
FROM scratch
FROM nginx:1.27.3
`;
		expect(read({ Dockerfile: text })).toEqual([
			'node tag:22.11.0-alpine',
			'python ?variable(PYTHON)',
			'golang tag:1.23.4',
			'nginx tag:1.27.3'
		]);
	});

	it('서로를 부르는 변수와 끝없이 늘어나는 변수에서 멈춘다', () => {
		const loops = `ARG A=$B\nARG B=$A\nFROM node:$A\n`;
		expect(read({ Dockerfile: loops })).toHaveLength(1);
		const grows = Array.from(
			{ length: 40 },
			(_, index) => `ARG V${index + 1}=$V${index}$V${index}$V${index}`
		);
		const text = ['ARG V0=xxxxxxxxxx', ...grows, 'FROM node:$V40'].join('\n');
		expect(read({ Dockerfile: text }).join().length).toBeLessThan(2000);
	});
});

describe('버전 파일', () => {
	it('도구 하나의 버전만 적힌 파일과 .tool-versions', () => {
		const files = {
			'.nvmrc': 'v22.11.0\n',
			'.python-version': '3.13.1\n3.12.8\n',
			'.tool-versions': 'ruby 3.3.6 # 앱\nnodejs lts\n'
		};
		expect(read(files)).toEqual(
			expect.arrayContaining(['nodejs tag:v22.11.0', 'python tag:3.13.1', 'ruby tag:3.3.6'])
		);
	});
});

describe('믿을 수 없는 파일', () => {
	it('깨진 파일은 알리고 나머지는 읽는다', () => {
		const result = readAll({
			'package.json': '{ "dependencies": ',
			'compose.yaml': 'services:\n  db: [',
			'pom.xml': '<project><dependencies>',
			'go.mod': 'module x\nrequire github.com/gin-gonic/gin v1.10.0\n'
		});
		expect(result.declared.map(({ name }) => name)).toEqual(['github.com/gin-gonic/gin']);
		expect(result.broken).toEqual(expect.arrayContaining(['package.json', 'compose.yaml']));
		expect(result.read).toEqual(['go.mod']);
	});

	it('물려받은 속성의 이름을 패키지로 착각하거나 더럽히지 않는다', () => {
		const files = {
			'package.json': `{"dependencies":{"__proto__":"1.0.0","constructor":"^1.0.0","toString":"^1.0.0"}}`,
			'package-lock.json': `{"lockfileVersion":3,"packages":{"":{},"__proto__":{"polluted":"yes"}}}`,
			'compose.yml': 'services:\n  __proto__:\n    image: postgres:16.1\n'
		};
		expect(() => readAll(files)).not.toThrow();
		expect(read(files)).toContain('constructor ?range');
		expect(({} as Record<string, unknown>).polluted).toBeUndefined();
	});

	it('별칭을 겹쳐 부풀린 YAML과 모양이 다른 값에서 멈추지 않는다', () => {
		const bomb = ['a: &a [x,x,x,x,x,x,x,x,x]']
			.concat(
				'bcdefgh'
					.split('')
					.map((name, index) => `${name}: &${name} [${`*${'abcdefg'[index]},`.repeat(9)}]`)
			)
			.concat('services: *h')
			.join('\n');
		expect(read({ 'compose.yml': bomb })).toEqual([]);
		expect(read({ 'package.json': '[]', 'composer.json': 'null', 'compose.yml': '- 1' })).toEqual(
			[]
		);
		expect(read({ 'package.json': '{"dependencies":{"next":15,"react":null}}' })).toEqual([]);
	});

	/** 되돌아가며 찾는 식이 있으면 입력이 늘 때 시간이 제곱으로 늘어난다. */
	it.each([
		['Dockerfile', `FROM ${'$'.repeat(100_000)}`],
		['Dockerfile', `${'ARG A=$A\n'.repeat(20_000)}FROM $A`],
		['requirements.txt', `a${' '.repeat(200_000)}b`],
		['requirements.txt', `a[${'b,'.repeat(100_000)}`],
		['build.gradle', `implementation '${'a:'.repeat(100_000)}`],
		['build.gradle', 'implementation('.repeat(20_000)],
		['build.gradle', `/*${'*'.repeat(200_000)}`],
		['pom.xml', '<a>'.repeat(50_000)],
		['pom.xml', `<project ${'a="'.repeat(60_000)}`],
		['go.mod', `require (${' '.repeat(200_000)}x`],
		['yarn.lock', `${'a@'.repeat(100_000)}:`],
		['Gemfile', `gem '${"a',".repeat(60_000)}`],
		['Gemfile.lock', `GEM\n${' '.repeat(200_000)}(`],
		['compose.yml', `a: ${'['.repeat(50_000)}`],
		['compose.yml', `services:\n  a:\n    image: ${'a/'.repeat(100_000)}`],
		['pnpm-lock.yaml', `importers:\n  .:\n    dependencies:\n      a: ${'('.repeat(100_000)}`]
	])('%s이 이상하게 길어도 금방 끝난다', (path, text) => {
		const from = performance.now();
		readAll({ [path]: text, 'package.json': '{"dependencies":{"a":"^1"}}' });
		expect(performance.now() - from).toBeLessThan(1500);
	});
});

describe('이름 없이 붙여넣은 글', () => {
	it.each([
		['{"dependencies":{"next":"15.1.2"}}', 'next 15.1.2'],
		['services:\n  db:\n    image: postgres:16.1', 'postgres tag:16.1'],
		['FROM node:22.11.0', 'node tag:22.11.0'],
		['django==4.2.16', 'django 4.2.16'],
		['module a\n\nrequire github.com/gin-gonic/gin v1.10.0', 'github.com/gin-gonic/gin v1.10.0'],
		['{"require":{"laravel/framework":"11.36.1"}}', 'laravel/framework 11.36.1'],
		[
			'<project><dependencies><dependency><groupId>a</groupId><artifactId>b</artifactId><version>1</version></dependency></dependencies></project>',
			'a:b 1'
		]
	])('%s', (text, expected) => {
		expect(read({ '': text })).toEqual([expected]);
	});

	it('알 수 없는 글은 읽지 않는다', () => {
		expect(readAll({ '': '안녕하세요' })).toMatchObject({ declared: [], read: [], broken: [] });
	});
});
