import type { AdvisoryScope, EcosystemId } from '#lib/data/types.ts';
import type { ConfirmedFix } from '#lib/judge/confirmed-fix.ts';
import type { LanguageId, RoleId } from '#lib/roles.ts';

/**
 * 수집 대상. 한 줄을 추가하면 수집부터 화면까지 반영된다.
 * - name: 저장소에 등록된 이름
 * - label: 화면에 적는 이름. 저장소의 이름이 제품 이름과 다를 때만 쓴다(Go의 표준 라이브러리는 stdlib다)
 * - slug: 주소에 쓰는 이름(/ko/next). 없으면 name. 모든 대상에서 겹치면 안 된다
 * - role: 메인 목록의 역할 필터에 쓰는 분류
 * - icon: simple-icons의 slug. 없으면 SETO 로고
 * - related: 골라서 쓰는 패키지. 같은 번호로 나오면 버전 표의 선택 모듈 열에, 별도 버전이면 관련 패키지 표에 둔다
 * - family: 기본 구성에 포함되고 본체와 같은 번호로 배포되는 패키지. 같은 버전 줄에 합쳐 센다.
 *   같은 번호로 나오는 것만으로는 family가 아니다. 화면 이름은 label에 적는다
 * - vendor: 출처(OSV, GitHub Advisory Database)보다 먼저 공개되는 제조사 공지. 출처에 없는 번호만 보충한다
 * - github: 버전 목록을 받을 GitHub 저장소. 패키지 저장소에 새 버전이 올라오지 않는 제품에 쓴다(Go, npm).
 *   출처도 그 버전들의 취약점은 늦게 알거나 모르므로 vendor를 꼭 같이 적는다
 */
export type Target = {
	ecosystem: EcosystemId;
	name: string;
	label?: string;
	slug?: string;
	role: RoleId;
	/** 저장소 종류로 언어를 알 수 없는 대상(언어 런타임)의 언어. 메인의 언어 필터에 쓴다. */
	language?: LanguageId;
	icon?: string;
	related?: string[];
	family?: string[];
	vendor?: VendorSource[];
	github?: GithubProduct;
	db?: DbSource;
	/** 본체와 같은 번호로 나오며 함께 쓰는 라이브러리의 버전을 정하는 Maven BOM. 의존성 화면이 생긴다. */
	bom?: string;
	/**
	 * 사이트에 내보내지 않는 이유. 검증을 통과하지 못했거나, 버전 목록이 멈췄거나,
	 * 후속 제품으로 바뀐 대상이다.
	 * 지우고 다시 수집하면 공개된다.
	 */
	excluded?: string;
};

/**
 * GitHub 릴리스로 배포하는 제품.
 * - modules: 출처가 같은 제품의 취약점을 올리는 다른 이름. 저장소를 옮긴 제품에 쓴다(Gitea).
 *   제품과 다른 번호를 쓰는 이름은 넣지 않는다(github.com/moby/moby/v2는 2.0.0-beta.31이다)
 * - tagPrefix: 태그에서 버전 앞에 붙는 말(`docker-v29.0.0`의 `docker-`)
 * - confirmedFixes: 기록에 고친 버전이 없어 끝이 열려 있지만 제조사가 릴리스 노트에 고쳤다고 적은 번호.
 *   범위를 좁히는 예외라서 하나씩 확인하고 근거 주소를 적는다. 쓸모가 없어지면 수집할 때 알려 준다
 */
export type GithubProduct = {
	repository: string;
	modules?: string[];
	tagPrefix?: string;
	confirmedFixes?: ConfirmedFix[];
};

/**
 * 제조사 공지를 읽는 곳.
 * - github: 저장소의 보안 공지. 패키지 이름이 정확히 맞는 것만 쓴다. 공지가 제품 이름으로 부르면
 *   products에 그 이름을 적는다
 * - spring: spring.io의 보안 공지. Maven 모듈 이름이 정확히 맞는 것만 쓴다
 * - cve: 그 제품의 CVE를 내는 기관의 기록. 패키지 주소 없이 제품 이름만 적는 곳에 쓴다.
 *   그 기관이 낸 기록에서 제품 이름이 products와 똑같은 항목만 본체의 취약점으로 본다
 */
export type VendorSource =
	| { kind: 'github'; repository: string; products?: string[] }
	| { kind: 'spring' }
	| { kind: 'cve'; source: string; keyword?: string; products: string[] };

/**
 * 데이터베이스·서버를 수집하는 방법.
 * - releases: endoflife.date release-data의 제품 이름
 * - series: 버전 계열을 나누는 자리. PostgreSQL은 10부터 첫 자리, 그 전은 두 자리다. Node.js는 1부터,
 *   .NET은 5부터 첫 자리다. Elasticsearch는 8부터 두 자리다.
 *   JDK는 버전 표기부터 달라서(8u432-b06, 17.0.13+11) jdk로 따로 읽는다
 * - cpes: NVD에서 CVE 번호를 찾을 때 쓰는 CPE(제조사:제품)
 * - cnas: 그 제품의 CVE를 내는 기관. keyword가 있으면 그 말이 든 것만 찾는다
 * - products: CVE 기록의 affected에서 이 제품으로 볼 이름
 * - advisoryHost: 제조사 공지로 볼 참고 링크의 호스트. `/`를 넣으면 그 경로 아래의 링크만 본다
 */
export type DbSource = {
	releases: string;
	series: 'major' | 'minor' | 'postgresql' | 'nodejs' | 'jdk' | 'dotnet' | 'elasticsearch';
	/**
	 * CVE 기록의 제품 이름 뒤에 계열과 설치 위치가 붙는 제품(`.NET 8.0 installed on Linux`).
	 * products에는 앞부분만 적는다.
	 */
	versionedProducts?: boolean;
	/**
	 * CVE 기록이 빠뜨린 계열을 채우는 보안 공지 저장소. 이슈의 패키지 표를 읽는다.
	 * 대조에 쓰는 출처와는 달라야 한다.
	 */
	announcements?: string;
	/** 영향 범위의 경계를 시험판(3.14.0a1)으로 적는 제품. 시험판 표시를 떼고 읽는다. */
	prereleaseBounds?: boolean;
	/** Oracle의 상한만 있는 범위는 같은 계열이다. Redis는 NVD의 분기별 분석 범위도 쓴다. */
	rangePolicy?: 'series' | 'redis';
	/** 화면에 표시할 보안 공지 집계 범위. */
	advisoryScope?: AdvisoryScope;
	/**
	 * 영향 범위를 CVE 기록 대신 얻는 곳. Node.js는 옛 CVE 기록에 계열만 적혀 있고, Ruby는 같이 든
	 * 기본 라이브러리의 취약점이 그 라이브러리 이름으로만 올라 있어서 각자의 취약점 목록을 쓴다.
	 * Java는 CVE 기록에 계열마다 버전 하나만 적혀 있어서 OpenJDK의 공지를 쓴다.
	 * Tomcat은 CVE 기록이 옛 범위를 글로 제각각 적어서 tomcat.apache.org의 공지를 함께 쓴다.
	 */
	feed?: 'nodejs-core' | 'ruby-advisory-db' | 'openjdk' | 'mariadb' | 'oracle-database' | 'tomcat';
	/** CVE 기록의 affected에 이 이름이 있고 products는 없으면 다른 제품의 취약점이라 뺀다. */
	otherProducts?: string[];
	/**
	 * CVE 기록의 제품 이름이나 packageName이 모두 여기에 있으면 서버가 아니라 클라이언트의 취약점이라 뺀다.
	 * Kafka의 새 기록은 클라이언트의 취약점도 `Apache Kafka`로 적고 packageName으로만 구별한다.
	 */
	clients?: string[];
	/** 배포자 이름으로 구별하는 동명 패키지. */
	otherVendors?: string[];
	/**
	 * 제조사가 보안 공지를 올리는 GitHub 저장소. CVE 기록에 제조사 값이 없으면 공지의 범위를 쓴다.
	 * 패키지 이름이 products에 든 공지만 본다.
	 */
	repository?: string;
	/**
	 * CVE 기록으로 찾을 수 없는 보안 수정을 보충하는 제조사 자료.
	 * - redis: 릴리스 노트의 보안 항목 중 CVE 번호가 없거나 기록이 공개되지 않은 것
	 * - php: 저장소 공지 중 CVE 번호나 기록이 없는 것과, 변경 기록에만 있는 CVE(같이 든 라이브러리)
	 */
	releaseFixes?: 'redis' | 'php';
	/** 시작이 없는 NVD 범위에 RustSec이 적은 시작 버전을 넣는다. */
	introducedFrom?: 'rustsec';
	/**
	 * CVE 기록과 따로 읽어 맞춰 보는 제조사 자료. 기록에 버전이 없으면 채우고, 더 넓으면 넓히고,
	 * 기록이 이 제품을 가리키지 않으면 보충한다.
	 * - elastic: 보안 공지 글 - kafka: 취약점 목록 - rabbitmq: 저장소 공지
	 * - mongodb: 알림 목록과 이슈의 수정 버전
	 */
	statements?: 'elastic' | 'kafka' | 'mongodb' | 'rabbitmq';
	/** 지원 목록에 없는 계열은 끝난 계열이다. 목록보다 오래된 계열만이 아니라 사이에 빠진 계열도 그렇다. */
	unlistedEnded?: boolean;
	/** 대조 출처가 지원 종료 계열도 적어서 모든 버전을 확인한다. */
	verifyAllVersions?: boolean;
	cpes: string[];
	cnas: { source: string; keyword?: string }[];
	products: string[];
	advisoryHost: string;
	advisories: string;
};

const npm = (
	role: RoleId,
	name: string,
	icon?: string,
	related?: string[],
	vendor?: VendorSource[]
): Target => ({ ecosystem: 'npm', name, role, icon, related, vendor });

/** 제조사가 자기 저장소에 올리는 보안 공지. */
const github = (...repositories: string[]): VendorSource[] =>
	repositories.map((repository) => ({ kind: 'github', repository }));

const SPRING: VendorSource[] = [{ kind: 'spring' }];

/** 제조사가 직접 낸 CVE 기록. */
const cve = (source: string, ...products: string[]): VendorSource => ({
	kind: 'cve',
	source,
	products
});

const HASHICORP = 'security@hashicorp.com';

/**
 * 제품은 계속 나오는데 패키지 저장소의 버전 목록이 몇 해 전에 멈춘 대상을 숨기는 이유.
 * 낡은 버전을 최신이라고 보여주게 된다. 실제 최신 버전은 2026-12-23에 확인했다.
 */
const stopped = (last: string, actual: string) =>
	`버전 목록이 ${last}에서 멈췄다. 실제 최신은 ${actual}`;

/** 배포자가 후속 제품으로 옮기라고 알린 대상을 숨기는 이유. 2026-12-23에 확인했다. */
const replaced = (reason: string, successor: string) => `${reason}. 후속은 ${successor}`;

/** Maven은 `그룹:아티팩트`로 등록돼 있고 주소에는 아티팩트 이름만 쓴다. */
const maven = (name: string, icon?: string, slug = name.split(':')[1]): Target => ({
	ecosystem: 'maven',
	name,
	slug,
	role: 'backend',
	icon
});

/** 나머지 종류의 대상. slug는 주소에 쓰는 이름이다. */
const of = (
	ecosystem: EcosystemId,
	role: RoleId,
	name: string,
	options: Pick<Target, 'slug' | 'icon' | 'label' | 'family' | 'related' | 'vendor' | 'github' | 'bom' | 'excluded'> = {}
): Target => ({ ecosystem, role, name, ...options });

const pypi = (role: RoleId, name: string, icon?: string): Target => ({
	ecosystem: 'pypi',
	name,
	role,
	icon
});

export const targets: Target[] = [
	npm('frontend', 'next', 'nextdotjs', undefined, github('vercel/next.js')),
	of('npm', 'frontend', 'react', {
		label: 'React',
		slug: 'react',
		icon: 'react',
		family: [
			'react-dom'
		],
		related: [
			'react-server-dom-webpack',
			'react-server-dom-turbopack',
			'react-server-dom-parcel'
		],
		vendor: github('facebook/react')
	}),
	npm('frontend', 'vue', 'vuedotjs', ['@vue/server-renderer', 'vue-template-compiler']),
	npm('frontend', 'nuxt', 'nuxt', [
		'@nuxt/nitro-server',
		'@nuxt/vite-builder',
		'@nuxt/webpack-builder',
		'@nuxt/rspack-builder',
		'@nuxt/schema',
		'@nuxt/devtools'
	]),
	npm('frontend', 'svelte', 'svelte'),
	npm('frontend', '@sveltejs/kit', 'svelte', [
		'@sveltejs/adapter-node',
		'@sveltejs/adapter-cloudflare',
		'@sveltejs/adapter-vercel',
		'@sveltejs/adapter-static'
	]),
	of('npm', 'frontend', '@angular/core', {
		label: 'Angular',
		slug: 'angular',
		icon: 'angular',
		// ng new의 package.json에 들어가는 패키지. 등록된 취약점이 없는 forms와 platform-browser는 적지 않는다.
		// https://github.com/angular/angular-cli/blob/main/packages/schematics/angular/workspace/files/package.json.template
		family: ['@angular/common', '@angular/compiler', '@angular/router'],
		related: [
			'@angular/platform-server',
			'@angular/service-worker',
			'@angular/ssr',
			'@angular/upgrade'
		],
		vendor: github('angular/angular', 'angular/angular-cli')
	}),
	npm('frontend', 'astro', 'astro', [
		'@astrojs/node',
		'@astrojs/cloudflare',
		'@astrojs/netlify',
		'@astrojs/vercel',
		'@astrojs/rss',
		'@astrojs/svelte',
		'@astrojs/solid-js'
	]),
	npm('frontend', 'react-router', 'reactrouter', [
		'react-router-dom',
		'@react-router/node',
		'@react-router/express',
		'@remix-run/router'
	]),
	npm('frontend', 'dompurify'),
	npm('frontend', 'next-auth'),
	npm('backend', 'express', 'express'),
	npm('backend', 'fastify', 'fastify', [
		'@fastify/static',
		'@fastify/middie',
		'@fastify/express',
		'@fastify/reply-from',
		'@fastify/http-proxy',
		'@fastify/multipart'
	]),
	of('npm', 'backend', '@nestjs/core', {
		label: 'NestJS',
		slug: 'nestjs',
		icon: 'nestjs',
		// nest new의 package.json에 들어가는 패키지.
		// https://github.com/nestjs/typescript-starter/blob/master/package.json
		family: ['@nestjs/common', '@nestjs/platform-express'],
		related: [
			'@nestjs/microservices',
			'@nestjs/platform-fastify',
			'@nestjs/devtools-integration'
		]
	}),
	npm('backend', 'koa', 'koa', ['@koa/router', '@koa/cors']),
	npm('backend', 'hono', 'hono', ['@hono/node-server', '@hono/oauth-providers']),
	npm('backend', 'sequelize', 'sequelize'),
	npm('backend', 'mongoose', 'mongoose'),
	npm('backend', 'multer'),
	npm('backend', 'undici'),
	npm('common', 'vite', 'vite', ['@vitejs/plugin-rsc']),
	npm('common', 'webpack', 'webpack', ['webpack-dev-server', 'webpack-dev-middleware']),
	npm('common', 'axios', 'axios', undefined, github('axios/axios')),
	npm('common', 'lodash', 'lodash', ['lodash-es', 'lodash-amd', 'lodash.template']),
	npm('common', 'socket.io', 'socketdotio', ['socket.io-parser', 'engine.io']),
	npm('desktop', 'electron', 'electron'),

	of('maven', 'backend', 'org.springframework:spring-core', {
		label: 'Spring Framework',
		slug: 'spring-framework',
		icon: 'spring',
		// spring-context와 같은 번호의 Spring 의존성을 기본 컨테이너로 본다.
		family: [
			'org.springframework:spring-context',
			'org.springframework:spring-beans',
			'org.springframework:spring-expression',
			'org.springframework:spring-aop'
		],
		related: [
			'org.springframework:spring-webmvc',
			'org.springframework:spring-web',
			'org.springframework:spring-webflux',
			'org.springframework:spring-jdbc',
			'org.springframework:spring-messaging',
			'org.springframework:spring-websocket',
			'org.springframework:spring-context-support',
			'org.springframework:spring-jms'
		],
		vendor: SPRING
	}),
	of('maven', 'backend', 'org.springframework.security:spring-security-core', {
		label: 'Spring Security',
		slug: 'spring-security',
		icon: 'springsecurity',
		// web과 config는 공식 문서가 최소 구성으로 적고, spring-boot-starter-security도 둘을 같이 설치한다.
		// https://docs.spring.io/spring-security/reference/getting-spring-security.html
		family: [
			'org.springframework.security:spring-security-crypto',
			'org.springframework.security:spring-security-web',
			'org.springframework.security:spring-security-config'
		],
		related: [
			'org.springframework.security:spring-security-oauth2-client',
			'org.springframework.security:spring-security-oauth2-resource-server'
		],
		vendor: SPRING
	}),
	of('maven', 'backend', 'org.springframework.boot:spring-boot', {
		label: 'Spring Boot',
		slug: 'spring-boot',
		icon: 'springboot',
		// 모든 스타터가 spring-boot-autoconfigure를 같이 설치한다.
		family: ['org.springframework.boot:spring-boot-autoconfigure'],
		related: [
			'org.springframework.boot:spring-boot-actuator',
			'org.springframework.boot:spring-boot-actuator-autoconfigure',
			'org.springframework.boot:spring-boot-cloudfoundry',
			'org.springframework.boot:spring-boot-security',
			'org.springframework.boot:spring-boot-webflux',
			'org.springframework.boot:spring-boot-session',
			'org.springframework.boot:spring-boot-http-client',
			'org.springframework.boot:spring-boot-data-redis',
			'org.springframework.boot:spring-boot-grpc-server',
			'org.springframework.boot:spring-boot-devtools',
			'org.springframework.boot:spring-boot-buildpack-platform',
			'org.springframework.boot:spring-boot-maven-plugin'
		],
		vendor: SPRING,
		bom: 'org.springframework.boot:spring-boot-dependencies'
	}),
	of('maven', 'backend', 'com.fasterxml.jackson.core:jackson-databind', {
		label: 'Jackson',
		slug: 'jackson',
		family: ['com.fasterxml.jackson.core:jackson-core'],
		related: ['com.fasterxml.jackson.dataformat:jackson-dataformat-xml']
	}),
	of('maven', 'backend', 'org.apache.logging.log4j:log4j-core', {
		label: 'Apache Log4j',
		slug: 'log4j',
		family: [
			'org.apache.logging.log4j:log4j-api'
		]
	}),
	of('maven', 'backend', 'io.netty:netty-common', {
		label: 'Netty',
		slug: 'netty',
		related: [
			'io.netty:netty-codec-http',
			'io.netty:netty-handler'
		]
	}),

	pypi('backend', 'django', 'django'),
	pypi('backend', 'flask', 'flask'),
	pypi('backend', 'fastapi', 'fastapi'),
	pypi('backend', 'starlette'),
	pypi('backend', 'aiohttp', 'aiohttp'),
	pypi('common', 'requests'),
	pypi('common', 'urllib3'),
	pypi('common', 'pillow'),
	pypi('common', 'langchain', 'langchain'),
	pypi('common', 'transformers', 'huggingface'),

	{
		ecosystem: 'db',
		name: 'PostgreSQL',
		slug: 'postgresql',
		role: 'database',
		icon: 'postgresql',
		db: {
			releases: 'postgresql',
			series: 'postgresql',
			cpes: ['postgresql:postgresql'],
			cnas: [{ source: 'f86ef6dc-4d3a-42ad-8f28-e6d5547a5007' }],
			products: ['PostgreSQL'],
			advisoryHost: 'www.postgresql.org',
			advisories: 'https://www.postgresql.org/support/security/'
		}
	},
	{
		ecosystem: 'db',
		name: 'MySQL',
		slug: 'mysql',
		role: 'database',
		icon: 'mysql',
		db: {
			releases: 'mysql',
			series: 'minor',
			rangePolicy: 'series',
			advisoryScope: 'mysql-server',
			cpes: ['oracle:mysql', 'mysql:mysql', 'oracle:mysql_server'],
			cnas: [{ source: 'secalert_us@oracle.com', keyword: 'MySQL Server' }],
			products: ['MySQL Server', 'MySQL'],
			otherProducts: [
				'mysql cluster', 'mysql ndb cluster', 'mysql shell', 'mysql client', 'mysql connectors',
				'mysql installer', 'curl', 'https://github.com/curl/curl', 'openssl', 'node', 'xstream',
				'spring framework', 'enterprise manager base platform', 'protobuf', 'dojo', 'nghttp2',
				'hibernate-validator'
			],
			advisoryHost: 'www.oracle.com',
			advisories: 'https://www.oracle.com/security-alerts/'
		}
	},
	{
		ecosystem: 'db',
		name: 'MariaDB',
		slug: 'mariadb',
		role: 'database',
		icon: 'mariadb',
		db: {
			releases: 'mariadb',
			series: 'minor',
			feed: 'mariadb',
			advisoryScope: 'mariadb-server',
			cpes: [],
			cnas: [],
			products: [],
			advisoryHost: 'mariadb.com/docs/server/security/cve/',
			advisories: 'https://mariadb.com/docs/server/security/cve/community-server'
		}
	},
	{
		ecosystem: 'db',
		name: 'Oracle Database',
		slug: 'oracle-database',
		role: 'database',
		db: {
			releases: 'oracle-database',
			series: 'major',
			feed: 'oracle-database',
			advisoryScope: 'oracle-database',
			verifyAllVersions: true,
			cpes: [],
			cnas: [],
			products: [],
			advisoryHost: 'www.oracle.com/security-alerts/',
			advisories: 'https://www.oracle.com/security-alerts/'
		}
	},
	{
		ecosystem: 'db',
		name: 'Redis',
		slug: 'redis',
		role: 'database',
		icon: 'redis',
		db: {
			releases: 'redis',
			series: 'minor',
			rangePolicy: 'redis',
			releaseFixes: 'redis',
			advisoryScope: 'redis-server',
			cpes: ['redis:redis', 'redislabs:redis'],
			cnas: [{ source: 'security-advisories@github.com', keyword: 'Redis' }],
			products: ['redis'],
			otherProducts: ['langchainjs', 'redisbloom', 'redistimeseries'],
			otherVendors: ['@langchain'],
			advisoryHost: 'github.com/redis/redis',
			advisories: 'https://github.com/redis/redis/releases'
		}
	},
	{
		ecosystem: 'db',
		name: 'MongoDB',
		slug: 'mongodb',
		role: 'database',
		icon: 'mongodb',
		db: {
			releases: 'mongodb',
			series: 'minor',
			statements: 'mongodb',
			verifyAllVersions: true,
			cpes: ['mongodb:mongodb'],
			cnas: [{ source: 'cna@mongodb.com' }],
			products: ['MongoDB Server', 'MongoDB', 'Server'],
			otherProducts: ['mongodb for vs code', 'rhscon-core'],
			advisoryHost: 'jira.mongodb.org',
			advisories: 'https://www.mongodb.com/resources/products/alerts'
		}
	},
	{
		ecosystem: 'db',
		name: 'Elasticsearch',
		slug: 'elasticsearch',
		role: 'database',
		icon: 'elasticsearch',
		db: {
			releases: 'elasticsearch',
			series: 'elasticsearch',
			statements: 'elastic',
			unlistedEnded: true,
			verifyAllVersions: true,
			cpes: ['elastic:elasticsearch', 'elasticsearch:elasticsearch'],
			// 제품 이름을 적지 않은 옛 기록이 있어 Elastic이 낸 번호를 전부 본다.
			cnas: [{ source: 'security@elastic.co' }],
			products: ['Elasticsearch'],
			otherProducts: ['elasticsearch-hadoop'],
			advisoryHost: 'discuss.elastic.co',
			advisories: 'https://discuss.elastic.co/c/announcements/security-announcements/31'
		}
	},
	{
		ecosystem: 'db',
		name: 'Apache Kafka',
		slug: 'kafka',
		role: 'infra',
		icon: 'apachekafka',
		db: {
			releases: 'apache-kafka',
			series: 'minor',
			statements: 'kafka',
			advisoryScope: 'kafka-server',
			verifyAllVersions: true,
			cpes: ['apache:kafka'],
			cnas: [{ source: 'security@apache.org', keyword: 'Kafka' }],
			products: ['Apache Kafka', 'Kafka', 'Apache Kafka Connect API'],
			otherProducts: ['eclipse jetty'],
			clients: [
				'Apache Kafka Client',
				'Apache Kafka Clients',
				'org.apache.kafka:kafka-clients',
				'org.apache.kafka:kafka-streams'
			],
			advisoryHost: 'kafka.apache.org',
			advisories: 'https://kafka.apache.org/community/cve-list/'
		}
	},
	{
		ecosystem: 'db',
		name: 'RabbitMQ',
		slug: 'rabbitmq',
		role: 'infra',
		icon: 'rabbitmq',
		db: {
			releases: 'rabbitmq',
			series: 'minor',
			statements: 'rabbitmq',
			advisoryScope: 'rabbitmq-server',
			verifyAllVersions: true,
			cpes: ['vmware:rabbitmq', 'pivotal_software:rabbitmq', 'broadcom:rabbitmq_server'],
			cnas: [
				{ source: 'security-advisories@github.com', keyword: 'RabbitMQ' },
				// CVE 번호를 적지 않은 공지에 번호를 낸 기관이다.
				{ source: 'disclosure@vulncheck.com', keyword: 'RabbitMQ' }
			],
			products: ['rabbitmq-server', 'RabbitMQ', 'RabbitMQ Server'],
			advisoryHost: 'github.com/rabbitmq/rabbitmq-server/security/advisories',
			advisories: 'https://github.com/rabbitmq/rabbitmq-server/security/advisories'
		}
	},
	{
		ecosystem: 'db',
		name: 'nginx',
		slug: 'nginx',
		role: 'infra',
		icon: 'nginx',
		db: {
			releases: 'nginx',
			series: 'minor',
			cpes: ['f5:nginx', 'nginx:nginx', 'igor_sysoev:nginx', 'f5:nginx_open_source'],
			cnas: [{ source: 'f5sirt@f5.com', keyword: 'NGINX' }],
			products: ['NGINX Open Source', 'nginx'],
			advisoryHost: 'my.f5.com',
			advisories: 'https://nginx.org/en/security_advisories.html'
		}
	},
	{
		ecosystem: 'db',
		name: 'Apache Tomcat',
		slug: 'tomcat',
		role: 'backend',
		icon: 'apachetomcat',
		db: {
			releases: 'tomcat',
			series: 'minor',
			feed: 'tomcat',
			cpes: [],
			cnas: [],
			products: [],
			advisoryHost: 'tomcat.apache.org',
			advisories: 'https://tomcat.apache.org/security.html'
		}
	},

	// 언어 런타임. 데이터베이스·서버와 같은 방법(CVE 공식 기록)으로 수집한다.
	{
		ecosystem: 'db',
		name: 'PHP',
		slug: 'php',
		role: 'runtime',
		language: 'php',
		icon: 'php',
		db: {
			releases: 'php',
			series: 'minor',
			releaseFixes: 'php',
			cpes: ['php:php'],
			cnas: [{ source: 'security@php.net' }],
			products: ['PHP'],
			advisoryHost: 'github.com',
			advisories: 'https://github.com/php/php-src/security/advisories'
		}
	},

	{
		ecosystem: 'db',
		name: 'Rust',
		slug: 'rust',
		role: 'runtime',
		language: 'rust',
		icon: 'rust',
		db: {
			releases: 'rust',
			series: 'minor',
			cpes: ['rust-lang:rust'],
			// Rust 프로젝트가 낸 CVE는 NVD에 CPE가 안 붙은 것이 있어 발행 기관으로도 찾는다.
			cnas: [{ source: '986d4109-89ea-491f-99fd-a8e4803919bd' }],
			products: ['Rust', 'std', 'rustc', 'rustdoc'],
			// 컴파일러와 표준 라이브러리만 본다. NVD는 cargo의 취약점 일부에도 Rust CPE를 붙인다.
			otherProducts: ['cargo'],
			repository: 'rust-lang/rust',
			introducedFrom: 'rustsec',
			verifyAllVersions: true,
			advisoryHost: 'github.com/rust-lang/rust/security/advisories',
			advisories: 'https://github.com/rust-lang/rust/security/advisories'
		}
	},

	{
		ecosystem: 'db',
		name: 'Node.js',
		slug: 'nodejs',
		role: 'runtime',
		language: 'javascript',
		icon: 'nodedotjs',
		db: {
			releases: 'nodejs',
			series: 'nodejs',
			feed: 'nodejs-core',
			cpes: [],
			// 목록에 아직 없는 번호를 찾는 데 쓴다. OpenJS 재단이 Node.js의 CVE를 낸다.
			cnas: [{ source: 'ce714d77-add3-4f53-aff5-83d477b104bb', keyword: 'Node.js' }],
			products: [],
			advisoryHost: 'nodejs.org',
			advisories: 'https://nodejs.org/en/blog/vulnerability'
		}
	},

	{
		ecosystem: 'db',
		name: 'Python',
		slug: 'python',
		role: 'runtime',
		language: 'python',
		icon: 'python',
		db: {
			releases: 'python',
			series: 'minor',
			prereleaseBounds: true,
			cpes: ['python:python'],
			cnas: [{ source: 'cna@python.org' }],
			products: ['CPython'],
			advisoryHost: 'mail.python.org',
			advisories: 'https://www.python.org/dev/security/'
		}
	},
	{
		ecosystem: 'db',
		name: 'Ruby',
		slug: 'ruby',
		role: 'runtime',
		language: 'ruby',
		icon: 'ruby',
		db: {
			releases: 'ruby',
			series: 'minor',
			feed: 'ruby-advisory-db',
			cpes: [],
			cnas: [],
			products: [],
			advisoryHost: 'www.ruby-lang.org',
			advisories: 'https://www.ruby-lang.org/en/security/'
		}
	},
	{
		ecosystem: 'db',
		name: 'Java',
		label: 'Java (OpenJDK)',
		slug: 'java',
		role: 'runtime',
		language: 'java',
		icon: 'openjdk',
		db: {
			releases: 'eclipse-temurin',
			series: 'jdk',
			feed: 'openjdk',
			cpes: [],
			cnas: [],
			products: [],
			advisoryHost: 'openjdk.org',
			advisories: 'https://openjdk.org/groups/vulnerability/advisories/'
		}
	},

	{
		ecosystem: 'go',
		name: 'stdlib',
		label: 'Go',
		slug: 'go',
		role: 'runtime',
		icon: 'go',
		related: ['toolchain']
	},

	{
		ecosystem: 'db',
		name: '.NET',
		slug: 'dotnet',
		role: 'runtime',
		language: 'csharp',
		icon: 'dotnet',
		db: {
			releases: 'dotnet',
			series: 'dotnet',
			versionedProducts: true,
			announcements: 'dotnet/announcements',
			cpes: ['microsoft:.net', 'microsoft:.net_core', 'microsoft:asp.net_core'],
			// 새 CVE는 NVD가 CPE를 붙이기 전이라 설명의 낱말로도 찾는다. 낱말은 통째로만 맞아
			// `.NET`이 `ASP.NET`을 찾지 못하고, QUIC과 Visual Studio만 적은 설명도 있다.
			cnas: ['.NET', 'ASP.NET', 'QUIC', 'Visual Studio'].map((keyword) => ({
				source: 'secure@microsoft.com',
				keyword
			})),
			products: ['.NET', '.NET Core', 'ASP.NET Core'],
			advisoryHost: 'msrc.microsoft.com',
			advisories: 'https://github.com/dotnet/announcements/issues?q=label%3ASecurity'
		}
	},

	// 모바일 프레임워크. 취약점은 대부분 OS나 앱에 등록돼서 프레임워크에 걸린 건수는 적다.
	{ ecosystem: 'npm', name: 'react-native', role: 'mobile', icon: 'react' },
	{ ecosystem: 'npm', name: 'expo', role: 'mobile', icon: 'expo' },
	{ ecosystem: 'npm', name: '@ionic/core', role: 'mobile', icon: 'ionic' },
	{ ecosystem: 'npm', name: 'cordova-android', role: 'mobile', icon: 'apachecordova' },

	of('packagist', 'backend', 'laravel/framework', {
		label: 'Laravel',
		slug: 'laravel',
		icon: 'laravel',
		family: [
			'illuminate/database'
		],
		vendor: github('laravel/framework')
	}),
	of('packagist', 'backend', 'symfony/symfony', {
		label: 'Symfony',
		slug: 'symfony',
		icon: 'symfony',
		family: [
			'symfony/http-foundation',
			'symfony/http-kernel',
			'symfony/security-http',
			'symfony/security-core',
			'symfony/routing',
			'symfony/yaml',
			'symfony/process',
			'symfony/mailer'
		]
	}),
	{ ecosystem: 'rubygems', name: 'rack', role: 'backend' },
	of('rubygems', 'backend', 'rails', {
		label: 'Ruby on Rails',
		slug: 'rails',
		icon: 'rubyonrails',
		family: [
			'actionpack',
			'activerecord',
			'activesupport',
			'actionview',
			'railties',
			'activestorage',
			'actionmailer',
			'actioncable',
			'activejob',
			'actiontext',
			'actionmailbox'
		],
		vendor: github('rails/rails')
	}),
	{ ecosystem: 'go', name: 'github.com/gin-gonic/gin', slug: 'gin', role: 'backend', icon: 'gin' },
	{ ecosystem: 'go', name: 'github.com/labstack/echo', slug: 'echo', role: 'backend' },
	{ ecosystem: 'go', name: 'github.com/gofiber/fiber', slug: 'fiber', role: 'backend' },

	// 2026-12-22에 넓힌 대상. 자주 쓰는 기술 스택 중 OSV에 취약점이 등록된 것을 골랐다.
	npm('frontend', 'jquery', 'jquery'),
	npm('frontend', 'bootstrap', 'bootstrap'),
	npm('frontend', 'moment'),
	npm('frontend', 'marked'),
	npm('frontend', 'handlebars', 'handlebarsdotjs'),
	npm('frontend', 'preact', 'preact'),
	npm('frontend', 'solid-js', 'solid'),
	npm('frontend', 'sanitize-html'),
	npm('frontend', 'tinymce'),
	npm('frontend', 'mermaid', 'mermaid'),
	npm('frontend', 'katex'),
	{ ecosystem: 'npm', name: 'highlight.js', slug: 'highlightjs', role: 'frontend' },
	npm('frontend', 'three', 'threedotjs'),
	npm('backend', 'jsonwebtoken', 'jsonwebtokens'),
	npm('backend', 'passport', 'passport'),
	npm('backend', 'ws'),
	npm('backend', 'graphql', 'graphql'),
	npm('backend', '@apollo/server', 'apollographql'),
	npm('backend', 'typeorm', 'typeorm'),
	npm('backend', 'knex'),
	npm('backend', 'pg'),
	npm('backend', 'mysql2'),
	npm('backend', 'nodemailer'),
	npm('backend', 'sharp'),
	npm('backend', 'puppeteer', 'puppeteer'),
	npm('backend', 'ejs', 'ejs'),
	npm('backend', 'body-parser'),
	npm('backend', 'http-proxy-middleware'),
	npm('backend', 'formidable'),
	npm('backend', 'xml2js'),
	npm('common', 'esbuild', 'esbuild'),
	npm('common', 'rollup', 'rollupdotjs'),
	npm('common', 'postcss', 'postcss'),
	npm('common', 'follow-redirects'),
	npm('common', 'minimist'),
	npm('common', 'semver'),
	npm('common', 'qs'),
	npm('common', 'node-fetch'),
	npm('common', 'crypto-js'),
	npm('common', 'protobufjs'),
	npm('common', 'tar'),
	npm('common', 'path-to-regexp'),
	npm('common', 'ua-parser-js'),

	of('maven', 'backend', 'org.springframework.cloud:spring-cloud-gateway-server', { slug: 'spring-cloud-gateway-server', icon: 'spring', label: 'Spring Cloud Gateway', vendor: SPRING }),
	maven('org.apache.struts:struts2-core', 'apache'),
	maven('org.apache.commons:commons-text', 'apache'),
	maven('commons-collections:commons-collections', 'apache'),
	maven('commons-fileupload:commons-fileupload', 'apache'),
	maven('commons-io:commons-io', 'apache'),
	maven('com.google.guava:guava'),
	maven('org.yaml:snakeyaml'),
	maven('com.h2database:h2', undefined, 'h2database'),
	maven('org.postgresql:postgresql', undefined, 'postgresql-jdbc'),
	maven('com.mysql:mysql-connector-j'),
	of('maven', 'backend', 'org.apache.kafka:kafka-clients', {
		slug: 'kafka-clients',
		icon: 'apachekafka',
		vendor: [
			{
				kind: 'cve',
				source: 'security@apache.org',
				keyword: 'Kafka',
				products: ['Apache Kafka Clients', 'Apache Kafka Client']
			}
		]
	}),
	maven('com.thoughtworks.xstream:xstream'),
	maven('com.squareup.okhttp3:okhttp'),
	maven('org.bouncycastle:bcprov-jdk18on'),
	of('maven', 'backend', 'ch.qos.logback:logback-classic', {
		label: 'Logback',
		slug: 'logback',
		family: [
			'ch.qos.logback:logback-core'
		]
	}),
	of('maven', 'backend', 'org.eclipse.jetty:jetty-server', {
		label: 'Eclipse Jetty',
		slug: 'jetty',
		icon: 'eclipsejetty',
		family: [
			'org.eclipse.jetty:jetty-http'
		]
	}),
	maven('io.undertow:undertow-core'),
	maven('org.apache.shiro:shiro-core', 'apache'),
	maven('org.apache.zookeeper:zookeeper', 'apache'),

	pypi('backend', 'sqlalchemy', 'sqlalchemy'),
	pypi('backend', 'werkzeug'),
	pypi('backend', 'jinja2', 'jinja'),
	pypi('backend', 'gunicorn', 'gunicorn'),
	pypi('backend', 'uvicorn'),
	pypi('backend', 'tornado'),
	pypi('backend', 'celery', 'celery'),
	pypi('backend', 'pydantic', 'pydantic'),
	pypi('backend', 'twisted'),
	pypi('backend', 'pyjwt', 'jsonwebtokens'),
	pypi('common', 'numpy', 'numpy'),
	pypi('common', 'pandas', 'pandas'),
	pypi('common', 'scikit-learn', 'scikitlearn'),
	pypi('common', 'torch', 'pytorch'),
	pypi('common', 'tensorflow', 'tensorflow'),
	pypi('common', 'llama-index'),
	pypi('common', 'streamlit', 'streamlit'),
	pypi('common', 'gradio'),
	pypi('common', 'mlflow', 'mlflow'),
	pypi('common', 'notebook', 'jupyter'),
	pypi('common', 'jupyter-server', 'jupyter'),
	pypi('common', 'scrapy', 'scrapy'),
	pypi('common', 'pyyaml'),
	pypi('common', 'cryptography'),
	pypi('common', 'paramiko'),
	pypi('common', 'lxml'),
	pypi('common', 'httpx'),
	pypi('common', 'setuptools'),

	of('packagist', 'backend', 'guzzlehttp/guzzle'),
	of('packagist', 'backend', 'twig/twig'),
	of('packagist', 'backend', 'phpmailer/phpmailer'),
	of('packagist', 'backend', 'drupal/core', { icon: 'drupal' }),
	of('packagist', 'backend', 'livewire/livewire', { icon: 'livewire' }),
	of('packagist', 'backend', 'monolog/monolog'),
	of('packagist', 'common', 'league/commonmark'),
	of('packagist', 'common', 'dompdf/dompdf'),
	of('packagist', 'common', 'tecnickcom/tcpdf'),
	of('packagist', 'common', 'smarty/smarty'),
	of('packagist', 'common', 'phpunit/phpunit'),

	of('rubygems', 'backend', 'devise'),
	of('rubygems', 'backend', 'puma'),
	of('rubygems', 'backend', 'sinatra'),
	of('rubygems', 'backend', 'omniauth'),
	of('rubygems', 'backend', 'sidekiq'),
	of('rubygems', 'backend', 'carrierwave'),
	of('rubygems', 'common', 'nokogiri'),
	of('rubygems', 'common', 'rexml'),

	of('go', 'common', 'golang.org/x/net', { slug: 'golang-x-net', icon: 'go' }),
	of('go', 'common', 'golang.org/x/crypto', { slug: 'golang-x-crypto', icon: 'go' }),
	of('go', 'backend', 'google.golang.org/grpc', { slug: 'grpc-go' }),
	of('go', 'backend', 'github.com/golang-jwt/jwt', { slug: 'golang-jwt' }),
	of('go', 'backend', 'gorm.io/gorm', { slug: 'gorm' }),
	of('go', 'backend', 'github.com/gorilla/websocket', { slug: 'gorilla-websocket' }),
	of('go', 'backend', 'github.com/go-chi/chi', { slug: 'chi' }),
	of('go', 'backend', 'github.com/beego/beego', { slug: 'beego' }),
	of('go', 'infra', 'github.com/docker/docker', {
		slug: 'docker',
		icon: 'docker',
		label: 'Docker',
		github: {
			repository: 'moby/moby',
			modules: ['github.com/moby/moby'],
			tagPrefix: 'docker-',
			// 기록은 28.5.2에서 끝난 옛 모듈(docker/docker)에 고친 버전이 없어 23.0.0 이상 전부라고 적었다.
			confirmedFixes: [
				{
					id: 'CVE-2026-115539',
					fixed: '29.9.3',
					source: 'https://github.com/moby/moby/releases/tag/docker-v29.9.3'
				}
			]
		},
		vendor: [
			{ kind: 'github', repository: 'moby/moby', products: ['Docker Engine', 'docker-ce'] },
			cve('security@docker.com', 'Docker Engine')
		]
	}),
	of('go', 'infra', 'github.com/hashicorp/vault', {
		slug: 'vault',
		icon: 'vault',
		label: 'Vault',
		github: { repository: 'hashicorp/vault' },
		vendor: [cve(HASHICORP, 'Vault')]
	}),

	of('crates', 'backend', 'actix-web', { icon: 'actix' }),
	of('crates', 'backend', 'axum'),
	of('crates', 'backend', 'hyper'),
	of('crates', 'backend', 'tower-http'),
	of('crates', 'backend', 'diesel'),
	of('crates', 'backend', 'sqlx'),
	of('crates', 'common', 'tokio'),
	of('crates', 'common', 'reqwest'),
	of('crates', 'common', 'openssl', { icon: 'openssl' }),
	of('crates', 'common', 'rustls'),
	of('crates', 'common', 'h2'),
	of('crates', 'common', 'regex'),
	of('crates', 'common', 'time'),
	of('crates', 'common', 'chrono'),
	of('crates', 'common', 'serde_json'),

	of('nuget', 'backend', 'Microsoft.Data.SqlClient', { slug: 'microsoft-data-sqlclient', icon: 'dotnet' }),
	of('nuget', 'backend', 'Npgsql', { slug: 'npgsql' }),
	of('nuget', 'backend', 'MongoDB.Driver', { slug: 'mongodb-driver' }),
	of('nuget', 'backend', 'Azure.Identity', { slug: 'azure-identity' }),
	of('nuget', 'backend', 'Microsoft.Identity.Client', { slug: 'microsoft-identity-client', icon: 'dotnet' }),
	of('nuget', 'common', 'Newtonsoft.Json', { slug: 'newtonsoft-json' }),
	of('nuget', 'common', 'System.Text.Json', { slug: 'system-text-json', icon: 'dotnet' }),
	of('nuget', 'common', 'System.Net.Http', { slug: 'system-net-http', icon: 'dotnet' }),
	of('nuget', 'common', 'SixLabors.ImageSharp', { slug: 'sixlabors-imagesharp' }),
	of('nuget', 'common', 'MessagePack', { slug: 'messagepack' }),
	of('nuget', 'common', 'log4net', { slug: 'log4net' }),
	of('nuget', 'common', 'RestSharp', { slug: 'restsharp' }),
	of('nuget', 'common', 'YamlDotNet', { slug: 'yamldotnet' }),
	of('nuget', 'common', 'AutoMapper', { slug: 'automapper' }),

	// 2026-12-23에 넓힌 대상. 분야마다 기본으로 쓰는 라이브러리는 등록된 취약점이 없어도 넣는다
	// (찾았을 때 "알려진 취약점 없음"도 답이다). 앱이나 서버로 배포되는 것(CMS, 쿠버네티스 등)은 넣지 않았다.
	// 다른 대상과 이름이 같으면 주소에 종류 꼬리표를 붙인다(redis-js, redis-py, redis-rb, redis-rs).
	npm('frontend', '@tanstack/react-router', 'tanstack'),
	npm('frontend', '@tanstack/react-query', 'reactquery'),
	npm('frontend', '@tanstack/react-start', 'tanstack'),
	npm('frontend', '@tanstack/react-table', 'reacttable'),
	npm('frontend', 'zustand'),
	npm('frontend', 'redux', 'redux'),
	npm('frontend', '@reduxjs/toolkit', 'redux'),
	npm('frontend', 'react-hook-form', 'reacthookform'),
	npm('frontend', 'swr', 'swr'),
	npm('frontend', 'tailwindcss', 'tailwindcss'),
	npm('frontend', 'styled-components', 'styledcomponents'),
	npm('frontend', '@emotion/react', 'react'),
	npm('frontend', 'i18next', 'i18next'),
	npm('frontend', 'vue-router', 'vuedotjs'),
	npm('frontend', 'pinia', 'pinia'),
	npm('frontend', 'lit', 'lit'),
	npm('frontend', 'alpinejs', 'alpinedotjs'),
	npm('frontend', 'htmx.org', 'htmx'),
	{ ecosystem: 'npm', name: 'chart.js', slug: 'chartjs', role: 'frontend', icon: 'chartdotjs' },
	npm('frontend', 'd3', 'd3'),
	npm('frontend', 'markdown-it', 'markdown'),
	npm('frontend', 'prismjs'),
	npm('frontend', '@mui/material', 'mui'),
	npm('frontend', 'antd', 'antdesign'),
	npm('frontend', 'quill'),
	npm('frontend', 'pdfjs-dist'),
	{ ecosystem: 'npm', name: 'video.js', slug: 'videojs', role: 'frontend' },
	npm('frontend', 'swiper', 'swiper'),
	npm('frontend', 'gatsby', 'gatsby'),
	npm('frontend', '@remix-run/react', 'remix'),
	npm('frontend', '@apollo/client', 'apollographql'),
	npm('frontend', 'react-markdown', 'react'),
	npm('frontend', 'mobx', 'mobx'),
	npm('frontend', 'rxjs', 'reactivex'),
	npm('frontend', 'recharts', 'react'),
	npm('frontend', 'ckeditor5'),
	npm('frontend', '@tiptap/core'),
	npm('frontend', 'vuetify', 'vuetify'),
	npm('frontend', 'element-plus'),
	npm('frontend', 'storybook', 'storybook'),
	npm('frontend', 'next-intl', 'nextdotjs'),
	npm('backend', 'prisma', 'prisma'),
	npm('backend', '@prisma/client', 'prisma'),
	npm('backend', 'drizzle-orm', 'drizzle'),
	npm('backend', '@mikro-orm/core'),
	npm('backend', 'objection'),
	{ ecosystem: 'npm', name: 'mongodb', slug: 'mongodb-js', role: 'backend', icon: 'mongodb' },
	{ ecosystem: 'npm', name: 'redis', slug: 'redis-js', role: 'backend', icon: 'redis' },
	npm('backend', 'ioredis', 'redis'),
	npm('backend', 'bullmq'),
	{ ecosystem: 'npm', name: 'bcrypt', slug: 'bcrypt-js', role: 'backend' },
	npm('backend', 'bcryptjs'),
	npm('backend', 'helmet'),
	npm('backend', 'cors'),
	npm('backend', 'dotenv', 'dotenv'),
	npm('backend', 'express-session'),
	npm('backend', 'cookie-parser'),
	npm('backend', 'morgan'),
	npm('backend', '@trpc/server', 'trpc'),
	npm('backend', 'class-validator'),
	npm('backend', 'class-transformer'),
	npm('backend', 'winston'),
	npm('backend', 'pino'),
	npm('backend', 'express-rate-limit'),
	npm('backend', 'passport-jwt'),
	npm('backend', 'socket.io-parser', 'socketdotio'),
	npm('backend', 'engine.io', 'socketdotio'),
	npm('backend', 'pm2', 'pm2'),
	npm('backend', 'nodemon', 'nodemon'),
	npm('backend', 'serve-static'),
	npm('backend', 'send'),
	npm('backend', 'express-fileupload'),
	npm('backend', 'busboy'),
	{ ecosystem: 'npm', name: 'mysql', slug: 'mysql-js', role: 'backend', icon: 'mysql' },
	npm('backend', 'sqlite3', 'sqlite'),
	npm('backend', 'better-sqlite3', 'sqlite'),
	npm('backend', 'aws-sdk'),
	npm('backend', 'firebase-admin', 'firebase'),
	npm('backend', '@supabase/supabase-js', 'supabase'),
	{ ecosystem: 'npm', name: 'openai', slug: 'openai-js', role: 'backend' },
	npm('backend', '@anthropic-ai/sdk', 'anthropic'),
	{ ecosystem: 'npm', name: 'langchain', slug: 'langchain-js', role: 'backend', icon: 'langchain' },
	npm('backend', '@modelcontextprotocol/sdk', 'modelcontextprotocol'),
	npm('backend', 'better-auth', 'betterauth'),
	npm('backend', '@clerk/nextjs', 'clerk'),
	npm('common', 'zod', 'zod'),
	npm('common', 'dayjs'),
	npm('common', 'date-fns', 'datefns'),
	npm('common', 'immer', 'immer'),
	npm('common', 'yup'),
	npm('common', 'joi'),
	npm('common', 'ajv'),
	npm('common', 'js-yaml', 'yaml'),
	npm('common', 'yaml', 'yaml'),
	npm('common', 'uuid'),
	npm('common', 'validator'),
	npm('common', 'nanoid'),
	npm('common', 'typescript', 'typescript'),
	npm('common', 'eslint', 'eslint'),
	npm('common', 'prettier', 'prettier'),
	npm('common', 'jest', 'jest'),
	npm('common', 'vitest', 'vitest'),
	npm('common', '@playwright/test'),
	npm('common', 'cypress', 'cypress'),
	npm('common', '@babel/core', 'babel'),
	npm('common', '@babel/traverse', 'babel'),
	npm('common', 'got'),
	npm('common', 'superagent'),
	npm('common', 'jose'),
	npm('common', 'xlsx'),
	npm('common', 'jsdom'),
	npm('common', 'cheerio'),
	npm('common', 'turbo', 'turborepo'),
	npm('common', 'parcel'),
	npm('common', 'terser'),
	npm('common', 'braces'),
	npm('common', 'cross-spawn'),
	npm('common', 'micromatch'),
	npm('common', 'glob'),
	npm('common', 'tough-cookie'),
	npm('common', 'cookie'),
	npm('common', 'form-data'),
	npm('common', 'fast-xml-parser'),
	npm('common', 'pnpm', 'pnpm'),
	{ ecosystem: 'npm', name: 'npm', slug: 'npm-cli', role: 'common', icon: 'npm' },
	npm('common', 'yarn', 'yarn'),
	npm('desktop', 'electron-updater', 'electron'),
	npm('desktop', 'electron-builder', 'electronbuilder'),
	npm('desktop', '@tauri-apps/api', 'tauri'),
	npm('desktop', '@tauri-apps/cli', 'tauri'),
	npm('desktop', 'nw'),
	npm('mobile', '@capacitor/core', 'capacitor'),
	npm('mobile', 'react-native-webview', 'react'),
	npm('mobile', 'cordova-ios', 'apachecordova'),
	npm('mobile', 'nativescript', 'nativescript'),
	npm('mobile', '@react-native-async-storage/async-storage', 'react'),

	maven('org.hibernate.orm:hibernate-core', 'hibernate'),
	maven('org.hibernate:hibernate-core', 'hibernate', 'hibernate-core-5'),
	maven('org.hibernate.validator:hibernate-validator', 'hibernate'),
	maven('org.mybatis:mybatis'),
	maven('org.mybatis:mybatis-spring'),
	maven('com.baomidou:mybatis-plus'),
	of('maven', 'backend', 'org.springframework.data:spring-data-jpa', { slug: 'spring-data-jpa', icon: 'spring', label: 'Spring Data JPA', vendor: SPRING }),
	of('maven', 'backend', 'org.springframework.data:spring-data-commons', { slug: 'spring-data-commons', icon: 'spring', label: 'Spring Data Commons', vendor: SPRING }),
	of('maven', 'backend', 'org.springframework.data:spring-data-rest-webmvc', { slug: 'spring-data-rest-webmvc', icon: 'spring', label: 'Spring Data REST', vendor: SPRING }),
	of('maven', 'backend', 'org.springframework.data:spring-data-mongodb', { slug: 'spring-data-mongodb', icon: 'spring', label: 'Spring Data MongoDB', vendor: SPRING }),
	of('maven', 'backend', 'org.springframework.data:spring-data-redis', { slug: 'spring-data-redis', icon: 'spring', label: 'Spring Data Redis', vendor: SPRING }),
	of('maven', 'backend', 'org.springframework.kafka:spring-kafka', { slug: 'spring-kafka', icon: 'spring', label: 'Spring for Apache Kafka', vendor: SPRING }),
	of('maven', 'backend', 'org.springframework.amqp:spring-amqp', { slug: 'spring-amqp', icon: 'spring', label: 'Spring AMQP', vendor: SPRING }),
	of('maven', 'backend', 'org.springframework.batch:spring-batch-core', { slug: 'spring-batch-core', icon: 'spring', label: 'Spring Batch', vendor: SPRING }),
	of('maven', 'backend', 'org.springframework.cloud:spring-cloud-config-server', { slug: 'spring-cloud-config-server', icon: 'spring', label: 'Spring Cloud Config', vendor: SPRING }),
	of('maven', 'backend', 'org.springframework.cloud:spring-cloud-function-context', { slug: 'spring-cloud-function-context', icon: 'spring', label: 'Spring Cloud Function', vendor: SPRING }),
	maven('com.querydsl:querydsl-jpa'),
	maven('org.jooq:jooq'),
	maven('io.jsonwebtoken:jjwt-api'),
	maven('com.nimbusds:nimbus-jose-jwt'),
	maven('com.auth0:java-jwt'),
	maven('com.google.code.gson:gson'),
	maven('org.apache.commons:commons-lang3', 'apache'),
	maven('org.apache.commons:commons-compress', 'apache'),
	maven('commons-beanutils:commons-beanutils', 'apache'),
	maven('commons-codec:commons-codec', 'apache'),
	maven('org.apache.httpcomponents:httpclient', 'apache'),
	maven('org.apache.httpcomponents.client5:httpclient5', 'apache'),
	of('maven', 'backend', 'org.apache.poi:poi', {
		label: 'Apache POI',
		slug: 'poi',
		icon: 'apache',
		related: [
			'org.apache.poi:poi-ooxml'
		]
	}),
	maven('org.thymeleaf:thymeleaf', 'thymeleaf'),
	maven('org.projectlombok:lombok'),
	maven('com.zaxxer:HikariCP'),
	maven('redis.clients:jedis', 'redis'),
	maven('io.lettuce:lettuce-core', 'redis'),
	maven('org.mongodb:mongodb-driver-sync', 'mongodb'),
	maven('org.elasticsearch:elasticsearch', 'elasticsearch', 'elasticsearch-java'),
	maven('org.apache.velocity:velocity-engine-core', 'apache'),
	maven('org.freemarker:freemarker', 'apachefreemarker'),
	maven('org.mariadb.jdbc:mariadb-java-client', 'mariadb'),
	maven('com.google.protobuf:protobuf-java'),
	maven('io.grpc:grpc-netty'),
	maven('org.quartz-scheduler:quartz'),
	maven('org.apache.tika:tika-core', 'apache'),
	maven('org.jsoup:jsoup'),
	maven('org.dom4j:dom4j'),
	maven('com.alibaba:fastjson'),
	maven('com.alibaba.fastjson2:fastjson2'),
	maven('io.vertx:vertx-core', 'eclipsevertdotx'),
	maven('io.quarkus:quarkus-core', 'quarkus'),
	maven('io.micronaut:micronaut-http'),
	maven('io.ktor:ktor-server-core', 'ktor'),
	maven('com.squareup.retrofit2:retrofit'),
	maven('org.apache.cxf:cxf-core', 'apache'),
	maven('org.apache.camel:camel-core', 'apache'),
	maven('org.apache.activemq:activemq-client', 'apache'),
	maven('org.apache.pdfbox:pdfbox', 'apache'),
	maven('org.json:json', undefined, 'json-java'),
	maven('com.itextpdf:itextpdf'),
	maven('org.liquibase:liquibase-core', 'liquibase'),
	maven('org.flywaydb:flyway-core', 'flyway'),
	maven('org.apache.sshd:sshd-core', 'apache'),
	maven('com.jayway.jsonpath:json-path'),
	maven('net.minidev:json-smart'),
	maven('org.codehaus.jettison:jettison'),
	maven('org.xerial.snappy:snappy-java'),
	maven('org.xerial:sqlite-jdbc', 'sqlite'),
	maven('com.oracle.database.jdbc:ojdbc11'),
	maven('com.microsoft.sqlserver:mssql-jdbc'),

	pypi('backend', 'djangorestframework', 'django'),
	pypi('backend', 'psycopg2', 'postgresql'),
	pypi('backend', 'psycopg', 'postgresql'),
	pypi('backend', 'pymongo', 'mongodb'),
	of('pypi', 'backend', 'redis', { slug: 'redis-py', icon: 'redis' }),
	pypi('backend', 'pymysql', 'mysql'),
	pypi('backend', 'mysql-connector-python', 'mysql'),
	pypi('backend', 'asyncpg', 'postgresql'),
	pypi('backend', 'peewee'),
	pypi('backend', 'tortoise-orm'),
	pypi('backend', 'sqlmodel'),
	pypi('backend', 'alembic', 'sqlalchemy'),
	pypi('backend', 'flask-cors', 'flask'),
	pypi('backend', 'flask-sqlalchemy', 'flask'),
	pypi('backend', 'flask-login', 'flask'),
	pypi('backend', 'passlib'),
	pypi('backend', 'python-jose'),
	pypi('backend', 'python-multipart'),
	pypi('backend', 'authlib'),
	pypi('backend', 'oauthlib'),
	pypi('backend', 'django-allauth', 'django'),
	pypi('backend', 'djangorestframework-simplejwt', 'django'),
	pypi('backend', 'sanic', 'sanic'),
	pypi('backend', 'bottle'),
	pypi('backend', 'pyramid'),
	pypi('backend', 'waitress'),
	pypi('backend', 'gevent', 'python'),
	pypi('backend', 'kombu'),
	pypi('backend', 'sentry-sdk', 'sentry'),
	pypi('backend', 'grpcio'),
	pypi('backend', 'graphene', 'graphql'),
	pypi('backend', 'strawberry-graphql'),
	pypi('backend', 'litestar'),
	pypi('backend', 'mcp', 'modelcontextprotocol'),
	pypi('common', 'boto3'),
	pypi('common', 'botocore'),
	pypi('common', 'pip', 'pypi'),
	pypi('common', 'certifi'),
	of('pypi', 'common', 'idna', { slug: 'idna-py' }),
	pypi('common', 'markdown'),
	pypi('common', 'bleach'),
	pypi('common', 'beautifulsoup4'),
	pypi('common', 'selenium', 'selenium'),
	of('pypi', 'common', 'openai', { slug: 'openai-py' }),
	pypi('common', 'anthropic', 'anthropic'),
	pypi('common', 'langchain-core', 'langchain'),
	pypi('common', 'langchain-community', 'langchain'),
	pypi('common', 'huggingface-hub', 'huggingface'),
	pypi('common', 'opencv-python', 'opencv'),
	pypi('common', 'matplotlib', 'python'),
	pypi('common', 'scipy', 'scipy'),
	pypi('common', 'pyarrow', 'apachearrow'),
	pypi('common', 'onnx', 'onnx'),
	pypi('common', 'keras', 'keras'),
	pypi('common', 'wheel'),
	pypi('common', 'virtualenv'),
	pypi('common', 'poetry', 'poetry'),
	pypi('common', 'python-dotenv'),
	pypi('common', 'pyopenssl'),
	pypi('common', 'pycryptodome'),
	of('pypi', 'common', 'rsa', { slug: 'rsa-py' }),
	pypi('common', 'ecdsa'),
	pypi('common', 'ujson'),
	pypi('common', 'orjson'),
	of('pypi', 'common', 'protobuf', { slug: 'protobuf-py' }),
	pypi('common', 'nltk'),
	pypi('common', 'joblib'),
	pypi('common', 'pytest', 'pytest'),
	pypi('common', 'black'),
	pypi('common', 'ipython', 'jupyter'),
	pypi('common', 'jupyterlab', 'jupyter'),
	pypi('common', 'dask', 'dask'),
	pypi('common', 'ray', 'ray'),
	pypi('common', 'litellm'),
	pypi('common', 'chromadb'),
	pypi('common', 'marshmallow'),
	pypi('common', 'zipp'),
	pypi('common', 'tqdm'),
	pypi('common', 'sqlparse'),
	pypi('common', 'pygments'),
	pypi('common', 'mako'),
	pypi('common', 'babel'),
	pypi('common', 'reportlab'),
	pypi('common', 'openpyxl'),
	pypi('common', 'xlrd'),
	pypi('common', 'imageio'),
	pypi('common', 'mistune'),
	of('pypi', 'common', 'docker', { slug: 'docker-py', icon: 'docker' }),

	of('packagist', 'backend', 'doctrine/orm', { icon: 'doctrine' }),
	of('packagist', 'backend', 'doctrine/dbal', { icon: 'doctrine' }),
	of('packagist', 'backend', 'laravel/sanctum', { icon: 'laravel' }),
	of('packagist', 'backend', 'laravel/passport', { icon: 'laravel' }),
	of('packagist', 'backend', 'filament/filament', { icon: 'filament' }),
	of('packagist', 'backend', 'composer/composer', { icon: 'composer' }),
	of('packagist', 'backend', 'phpoffice/phpspreadsheet'),
	of('packagist', 'backend', 'league/flysystem'),
	of('packagist', 'backend', 'firebase/php-jwt'),
	of('packagist', 'backend', 'lcobucci/jwt'),
	of('packagist', 'backend', 'nesbot/carbon'),
	of('packagist', 'backend', 'slim/slim'),
	of('packagist', 'backend', 'codeigniter4/framework', { icon: 'codeigniter' }),
	of('packagist', 'backend', 'cakephp/cakephp', { icon: 'cakephp' }),
	of('packagist', 'backend', 'yiisoft/yii2'),
	of('packagist', 'backend', 'phpseclib/phpseclib'),
	of('packagist', 'backend', 'mpdf/mpdf'),
	of('packagist', 'backend', 'intervention/image'),
	of('packagist', 'backend', 'laminas/laminas-diactoros'),
	of('packagist', 'backend', 'api-platform/core'),
	of('packagist', 'backend', 'barryvdh/laravel-dompdf', { icon: 'laravel' }),
	of('packagist', 'backend', 'spatie/laravel-permission', { icon: 'laravel' }),
	of('packagist', 'backend', 'swiftmailer/swiftmailer'),
	of('packagist', 'backend', 'aws/aws-sdk-php'),
	of('packagist', 'backend', 'erusev/parsedown'),
	of('packagist', 'backend', 'ezyang/htmlpurifier'),

	of('rubygems', 'backend', 'sequel'),
	of('rubygems', 'backend', 'jwt'),
	of('rubygems', 'backend', 'bcrypt', { slug: 'bcrypt-rb' }),
	of('rubygems', 'backend', 'rack-cors'),
	of('rubygems', 'backend', 'doorkeeper'),
	of('rubygems', 'backend', 'pundit'),
	of('rubygems', 'backend', 'cancancan'),
	of('rubygems', 'backend', 'graphql', { slug: 'graphql-rb', icon: 'graphql' }),
	of('rubygems', 'backend', 'faraday'),
	of('rubygems', 'backend', 'httparty'),
	of('rubygems', 'backend', 'rest-client'),
	of('rubygems', 'backend', 'redis', { slug: 'redis-rb', icon: 'redis' }),
	of('rubygems', 'backend', 'loofah'),
	of('rubygems', 'backend', 'rails-html-sanitizer', { icon: 'rubyonrails' }),
	of('rubygems', 'backend', 'kaminari'),
	of('rubygems', 'backend', 'bundler', { icon: 'rubygems' }),
	of('rubygems', 'backend', 'webrick'),
	of('rubygems', 'backend', 'json', { slug: 'json-rb' }),
	of('rubygems', 'backend', 'rdoc'),
	of('rubygems', 'backend', 'yard'),
	of('rubygems', 'backend', 'jekyll', { icon: 'jekyll' }),
	of('rubygems', 'backend', 'sprockets'),
	of('rubygems', 'backend', 'sanitize'),
	of('rubygems', 'backend', 'redcarpet'),
	of('rubygems', 'backend', 'kramdown'),
	of('rubygems', 'backend', 'mini_magick'),
	of('rubygems', 'backend', 'rmagick'),
	of('rubygems', 'backend', 'shrine'),
	of('rubygems', 'backend', 'grape'),
	of('rubygems', 'backend', 'resque'),
	of('rubygems', 'backend', 'delayed_job'),
	of('rubygems', 'backend', 'devise_token_auth'),
	of('rubygems', 'backend', 'activeadmin'),
	of('rubygems', 'backend', 'rails_admin', { icon: 'rubyonrails' }),
	of('rubygems', 'backend', 'rack-protection'),
	of('rubygems', 'backend', 'rack-session'),
	of('rubygems', 'backend', 'net-imap'),
	of('rubygems', 'backend', 'uri'),
	of('rubygems', 'backend', 'cgi'),
	of('rubygems', 'backend', 'addressable'),
	of('rubygems', 'backend', 'ruby-saml'),
	of('rubygems', 'backend', 'omniauth-saml'),
	of('rubygems', 'backend', 'paperclip'),
	of('rubygems', 'backend', 'turbo-rails', { icon: 'rubyonrails' }),
	of('rubygems', 'backend', 'pg', { slug: 'pg-rb', icon: 'postgresql' }),
	of('rubygems', 'backend', 'mysql2', { slug: 'mysql2-rb', icon: 'mysql' }),
	of('rubygems', 'backend', 'thor'),
	of('rubygems', 'backend', 'rake'),
	of('rubygems', 'backend', 'rubyzip'),
	of('rubygems', 'backend', 'websocket-extensions'),
	of('rubygems', 'backend', 'globalid'),
	of('rubygems', 'backend', 'image_processing'),

	of('go', 'backend', 'entgo.io/ent', { slug: 'ent' }),
	of('go', 'backend', 'github.com/jmoiron/sqlx', { slug: 'sqlx-go' }),
	of('go', 'backend', 'github.com/jackc/pgx', { slug: 'pgx', icon: 'postgresql' }),
	of('go', 'backend', 'github.com/go-sql-driver/mysql', { slug: 'go-sql-driver-mysql', icon: 'mysql' }),
	of('go', 'backend', 'github.com/redis/go-redis', { slug: 'go-redis', icon: 'redis' }),
	of('go', 'backend', 'go.mongodb.org/mongo-driver', { slug: 'mongo-go-driver', icon: 'mongodb' }),
	of('go', 'backend', 'github.com/gorilla/mux', { slug: 'gorilla-mux' }),
	of('go', 'backend', 'github.com/gorilla/sessions', { slug: 'gorilla-sessions' }),
	of('go', 'backend', 'github.com/gorilla/csrf', { slug: 'gorilla-csrf' }),
	of('go', 'backend', 'github.com/gorilla/schema', { slug: 'gorilla-schema' }),
	of('go', 'backend', 'github.com/valyala/fasthttp', { slug: 'fasthttp' }),
	of('go', 'backend', 'github.com/kataras/iris', { slug: 'iris', excluded: stopped('v11.1.1(2019)', 'v14.0.1') }),
	of('go', 'backend', 'github.com/go-playground/validator', { slug: 'go-playground-validator', excluded: stopped('v9.31.0(2019)', 'v10.30.6') }),
	of('go', 'backend', 'github.com/dgrijalva/jwt-go', { slug: 'dgrijalva-jwt-go' }),
	of('go', 'backend', 'github.com/gin-contrib/cors', { slug: 'gin-contrib-cors' }),
	of('go', 'backend', 'github.com/coreos/go-oidc', { slug: 'go-oidc' }),
	of('go', 'backend', 'github.com/go-jose/go-jose', { slug: 'go-jose' }),
	of('go', 'backend', 'github.com/quic-go/quic-go', { slug: 'quic-go' }),
	of('go', 'backend', 'github.com/gogo/protobuf', { slug: 'gogo-protobuf' }),
	of('go', 'backend', 'github.com/go-git/go-git', { slug: 'go-git' }),
	of('go', 'backend', 'github.com/minio/minio-go', { slug: 'minio-go', icon: 'minio' }),
	of('go', 'backend', 'github.com/aws/aws-sdk-go', { slug: 'aws-sdk-go' }),
	of('go', 'backend', 'github.com/gofiber/websocket', { slug: 'gofiber-websocket' }),
	of('go', 'backend', 'github.com/rs/cors', { slug: 'rs-cors' }),
	of('go', 'backend', 'github.com/microcosm-cc/bluemonday', { slug: 'bluemonday' }),
	of('go', 'backend', 'github.com/yuin/goldmark', { slug: 'goldmark' }),
	of('go', 'backend', 'github.com/russross/blackfriday', { slug: 'blackfriday' }),
	of('go', 'backend', 'github.com/mattn/go-sqlite3', { slug: 'go-sqlite3', icon: 'sqlite' }),
	of('go', 'backend', 'github.com/lib/pq', { slug: 'pq', icon: 'postgresql' }),
	of('go', 'backend', 'github.com/emicklei/go-restful', { slug: 'go-restful' }),
	of('go', 'backend', 'github.com/graphql-go/graphql', { slug: 'graphql-go', icon: 'graphql' }),
	of('go', 'backend', 'github.com/99designs/gqlgen', { slug: 'gqlgen', icon: 'graphql' }),
	of('go', 'backend', 'github.com/go-resty/resty', { slug: 'resty' }),
	of('go', 'backend', 'github.com/tidwall/gjson', { slug: 'gjson' }),
	of('go', 'backend', 'github.com/buger/jsonparser', { slug: 'jsonparser' }),
	of('go', 'backend', 'github.com/pkg/sftp', { slug: 'sftp' }),
	of('go', 'common', 'google.golang.org/protobuf', { slug: 'protobuf-go' }),
	of('go', 'common', 'github.com/golang/protobuf', { slug: 'golang-protobuf' }),
	of('go', 'common', 'golang.org/x/text', { slug: 'golang-x-text', icon: 'go' }),
	of('go', 'common', 'golang.org/x/sys', { slug: 'golang-x-sys', icon: 'go' }),
	of('go', 'common', 'golang.org/x/oauth2', { slug: 'golang-x-oauth2', icon: 'go' }),
	of('go', 'common', 'golang.org/x/image', { slug: 'golang-x-image', icon: 'go' }),
	of('go', 'common', 'golang.org/x/tools', { slug: 'golang-x-tools', icon: 'go' }),
	of('go', 'common', 'github.com/spf13/cobra', { slug: 'cobra' }),
	of('go', 'common', 'github.com/spf13/viper', { slug: 'viper' }),
	of('go', 'common', 'github.com/sirupsen/logrus', { slug: 'logrus' }),
	of('go', 'common', 'go.uber.org/zap', { slug: 'zap' }),
	of('go', 'common', 'gopkg.in/yaml.v2', { slug: 'go-yaml-v2' }),
	of('go', 'common', 'gopkg.in/yaml.v3', { slug: 'go-yaml-v3' }),
	of('go', 'common', 'github.com/ulikunitz/xz', { slug: 'xz' }),
	of('go', 'common', 'github.com/klauspost/compress', { slug: 'compress' }),
	of('go', 'common', 'github.com/mholt/archiver', { slug: 'archiver' }),
	of('go', 'common', 'github.com/hashicorp/go-getter', { slug: 'go-getter' }),
	of('go', 'common', 'github.com/hashicorp/go-retryablehttp', { slug: 'go-retryablehttp' }),
	of('go', 'common', 'github.com/cloudflare/circl', { slug: 'circl' }),
	of('go', 'common', 'github.com/expr-lang/expr', { slug: 'expr' }),
	of('go', 'common', 'github.com/Masterminds/goutils', { slug: 'goutils' }),
	of('go', 'common', 'github.com/golang/glog', { slug: 'glog' }),
	of('go', 'desktop', 'github.com/wailsapp/wails', { slug: 'wails', icon: 'wails' }),
	of('go', 'infra', 'github.com/nats-io/nats-server', { slug: 'nats-server', icon: 'natsdotio', label: 'NATS Server' }),

	of('crates', 'backend', 'sea-orm'),
	of('crates', 'backend', 'rocket'),
	of('crates', 'backend', 'warp'),
	of('crates', 'backend', 'tonic'),
	of('crates', 'backend', 'tungstenite'),
	of('crates', 'backend', 'tokio-tungstenite'),
	of('crates', 'backend', 'jsonwebtoken', { slug: 'jsonwebtoken-rs' }),
	of('crates', 'backend', 'rusqlite', { icon: 'sqlite' }),
	of('crates', 'backend', 'lettre'),
	of('crates', 'backend', 'tera'),
	of('crates', 'backend', 'askama'),
	of('crates', 'backend', 'quinn'),
	of('crates', 'backend', 'tower'),
	of('crates', 'backend', 'salvo'),
	of('crates', 'backend', 'poem'),
	of('crates', 'backend', 'actix-http'),
	of('crates', 'backend', 'actix-files'),
	of('crates', 'backend', 'hyper-util'),
	of('crates', 'backend', 'axum-core'),
	of('crates', 'backend', 'trust-dns-proto'),
	of('crates', 'backend', 'hickory-proto'),
	of('crates', 'backend', 'pingora'),
	of('crates', 'backend', 'redis', { slug: 'redis-rs', icon: 'redis' }),
	of('crates', 'backend', 'mysql', { slug: 'mysql-rs', icon: 'mysql' }),
	of('crates', 'backend', 'postgres', { icon: 'postgresql' }),
	of('crates', 'common', 'serde'),
	of('crates', 'common', 'serde_yaml'),
	of('crates', 'common', 'clap'),
	of('crates', 'common', 'rand'),
	of('crates', 'common', 'bytes'),
	of('crates', 'common', 'futures'),
	of('crates', 'common', 'crossbeam'),
	of('crates', 'common', 'crossbeam-channel'),
	of('crates', 'common', 'smallvec'),
	of('crates', 'common', 'ring'),
	of('crates', 'common', 'rustls-webpki'),
	of('crates', 'common', 'webpki'),
	of('crates', 'common', 'image'),
	of('crates', 'common', 'url'),
	of('crates', 'common', 'http'),
	of('crates', 'common', 'tar', { slug: 'tar-rs' }),
	of('crates', 'common', 'zip'),
	of('crates', 'common', 'git2'),
	of('crates', 'common', 'yaml-rust'),
	of('crates', 'common', 'nix'),
	of('crates', 'common', 'mio'),
	of('crates', 'common', 'base64'),
	of('crates', 'common', 'pulldown-cmark'),
	of('crates', 'common', 'ammonia'),
	of('crates', 'common', 'comrak'),
	of('crates', 'common', 'mdbook', { icon: 'mdbook' }),
	of('crates', 'common', 'cargo', { icon: 'rust' }),
	of('crates', 'common', 'rustix'),
	of('crates', 'common', 'hashbrown'),
	of('crates', 'common', 'flate2'),
	of('crates', 'common', 'once_cell'),
	of('crates', 'common', 'anyhow'),
	of('crates', 'common', 'thiserror'),
	of('crates', 'common', 'tracing'),
	of('crates', 'common', 'curve25519-dalek'),
	of('crates', 'common', 'ed25519-dalek'),
	of('crates', 'common', 'rsa', { slug: 'rsa-rs' }),
	of('crates', 'common', 'idna', { slug: 'idna-rs' }),
	of('crates', 'common', 'shlex'),
	of('crates', 'common', 'atty'),
	of('crates', 'common', 'memoffset'),
	of('crates', 'common', 'lz4-sys'),
	of('crates', 'common', 'zerocopy'),
	of('crates', 'common', 'ahash'),
	of('crates', 'common', 'spin'),
	of('crates', 'common', 'arrow', { icon: 'apachearrow' }),
	of('crates', 'common', 'polars', { icon: 'polars' }),
	of('crates', 'common', 'prost'),
	of('crates', 'common', 'protobuf', { slug: 'protobuf-rs' }),
	of('crates', 'common', 'aws-sdk-s3'),
	of('crates', 'common', 'ruzstd'),
	of('crates', 'common', 'gix'),
	of('crates', 'desktop', 'tauri', { icon: 'tauri' }),

	of('nuget', 'backend', 'Microsoft.EntityFrameworkCore', { slug: 'microsoft-entityframeworkcore', icon: 'dotnet' }),
	of('nuget', 'backend', 'Dapper', { slug: 'dapper' }),
	of('nuget', 'backend', 'Microsoft.AspNetCore.Identity', { slug: 'microsoft-aspnetcore-identity', icon: 'dotnet' }),
	of('nuget', 'backend', 'Microsoft.AspNetCore.Authentication.JwtBearer', { slug: 'microsoft-aspnetcore-authentication-jwtbearer', icon: 'dotnet' }),
	of('nuget', 'backend', 'System.IdentityModel.Tokens.Jwt', { slug: 'system-identitymodel-tokens-jwt', icon: 'dotnet' }),
	of('nuget', 'backend', 'Microsoft.IdentityModel.JsonWebTokens', { slug: 'microsoft-identitymodel-jsonwebtokens', icon: 'dotnet' }),
	of('nuget', 'backend', 'Swashbuckle.AspNetCore', { slug: 'swashbuckle-aspnetcore', icon: 'swagger' }),
	of('nuget', 'backend', 'StackExchange.Redis', { slug: 'stackexchange-redis', icon: 'redis' }),
	of('nuget', 'backend', 'MySql.Data', { slug: 'mysql-data', icon: 'mysql' }),
	of('nuget', 'backend', 'MySqlConnector', { slug: 'mysqlconnector', icon: 'mysql' }),
	of('nuget', 'backend', 'System.Data.SqlClient', { slug: 'system-data-sqlclient', icon: 'dotnet' }),
	of('nuget', 'backend', 'Microsoft.Data.Sqlite', { slug: 'microsoft-data-sqlite', icon: 'sqlite' }),
	of('nuget', 'backend', 'Grpc.Core', { slug: 'grpc-core', excluded: replaced('유지보수만 하고 정식 버전은 2.46.6(2023)이 마지막이다', 'Grpc.Net.Client') }),
	of('nuget', 'backend', 'Grpc.Net.Client', { slug: 'grpc-net-client' }),
	of('nuget', 'backend', 'Hangfire.Core', { slug: 'hangfire-core' }),
	of('nuget', 'backend', 'MassTransit', { slug: 'masstransit' }),
	of('nuget', 'backend', 'Duende.IdentityServer', { slug: 'duende-identityserver' }),
	of('nuget', 'backend', 'Microsoft.AspNetCore.Server.Kestrel.Core', { slug: 'microsoft-aspnetcore-server-kestrel-core', icon: 'dotnet' }),
	of('nuget', 'backend', 'Microsoft.AspNetCore.SignalR', { slug: 'microsoft-aspnetcore-signalr', icon: 'dotnet' }),
	of('nuget', 'backend', 'Microsoft.AspNetCore.Mvc', { slug: 'microsoft-aspnetcore-mvc', icon: 'dotnet' }),
	of('nuget', 'backend', 'Microsoft.AspNetCore.Http', { slug: 'microsoft-aspnetcore-http', icon: 'dotnet' }),
	of('nuget', 'backend', 'Microsoft.Owin', { slug: 'microsoft-owin', icon: 'dotnet' }),
	of('nuget', 'backend', 'Yarp.ReverseProxy', { slug: 'yarp-reverseproxy' }),
	of('nuget', 'backend', 'Microsoft.Identity.Web', { slug: 'microsoft-identity-web', icon: 'dotnet' }),
	of('nuget', 'backend', 'Microsoft.Extensions.Caching.Memory', { slug: 'microsoft-extensions-caching-memory', icon: 'dotnet' }),
	of('nuget', 'backend', 'Microsoft.SemanticKernel.Core', { slug: 'microsoft-semantickernel-core', icon: 'dotnet' }),
	of('nuget', 'backend', 'ModelContextProtocol', { slug: 'modelcontextprotocol' }),
	of('nuget', 'backend', 'Azure.Storage.Blobs', { slug: 'azure-storage-blobs' }),
	of('nuget', 'backend', 'AWSSDK.S3', { slug: 'awssdk-s3' }),
	of('nuget', 'backend', 'Oracle.ManagedDataAccess.Core', { slug: 'oracle-manageddataaccess-core' }),
	of('nuget', 'backend', 'Microsoft.Azure.Cosmos', { slug: 'microsoft-azure-cosmos', icon: 'dotnet' }),
	of('nuget', 'backend', 'Elasticsearch.Net', { slug: 'elasticsearch-net', icon: 'elasticsearch', excluded: replaced('NuGet에 Legacy로 표시됐다', 'Elastic.Clients.Elasticsearch') }),
	of('nuget', 'backend', 'RabbitMQ.Client', { slug: 'rabbitmq-client', icon: 'rabbitmq' }),
	of('nuget', 'backend', 'Confluent.Kafka', { slug: 'confluent-kafka', icon: 'apachekafka' }),
	of('nuget', 'backend', 'NServiceBus', { slug: 'nservicebus' }),
	of('nuget', 'common', 'Serilog', { slug: 'serilog' }),
	of('nuget', 'common', 'NLog', { slug: 'nlog' }),
	of('nuget', 'common', 'MediatR', { slug: 'mediatr' }),
	of('nuget', 'common', 'FluentValidation', { slug: 'fluentvalidation' }),
	of('nuget', 'common', 'Polly', { slug: 'polly' }),
	of('nuget', 'common', 'NPOI', { slug: 'npoi' }),
	of('nuget', 'common', 'EPPlus', { slug: 'epplus' }),
	of('nuget', 'common', 'HtmlAgilityPack', { slug: 'htmlagilitypack' }),
	of('nuget', 'common', 'HtmlSanitizer', { slug: 'htmlsanitizer' }),
	of('nuget', 'common', 'Google.Protobuf', { slug: 'google-protobuf' }),
	of('nuget', 'common', 'SharpZipLib', { slug: 'sharpziplib' }),
	of('nuget', 'common', 'DotNetZip', { slug: 'dotnetzip' }),
	of('nuget', 'common', 'BouncyCastle.Cryptography', { slug: 'bouncycastle-cryptography' }),
	of('nuget', 'common', 'Portable.BouncyCastle', { slug: 'portable-bouncycastle' }),
	of('nuget', 'common', 'SkiaSharp', { slug: 'skiasharp' }),
	of('nuget', 'common', 'System.Drawing.Common', { slug: 'system-drawing-common', icon: 'dotnet' }),
	of('nuget', 'common', 'System.Security.Cryptography.Xml', { slug: 'system-security-cryptography-xml', icon: 'dotnet' }),
	of('nuget', 'common', 'System.Security.Cryptography.Pkcs', { slug: 'system-security-cryptography-pkcs', icon: 'dotnet' }),
	of('nuget', 'common', 'System.Formats.Asn1', { slug: 'system-formats-asn1', icon: 'dotnet' }),
	of('nuget', 'common', 'System.Text.Encodings.Web', { slug: 'system-text-encodings-web', icon: 'dotnet' }),
	of('nuget', 'common', 'System.Linq.Dynamic.Core', { slug: 'system-linq-dynamic-core', icon: 'dotnet' }),
	of('nuget', 'common', 'NuGet.Protocol', { slug: 'nuget-protocol', icon: 'nuget' }),
	of('nuget', 'common', 'NuGet.CommandLine', { slug: 'nuget-commandline', icon: 'nuget' }),
	of('nuget', 'common', 'Markdig', { slug: 'markdig' }),
	of('nuget', 'common', 'CsvHelper', { slug: 'csvhelper' }),
	of('nuget', 'common', 'SharpCompress', { slug: 'sharpcompress' }),
	of('nuget', 'common', 'Snappier', { slug: 'snappier' }),
	of('nuget', 'common', 'xunit'),
	of('nuget', 'common', 'NUnit', { slug: 'nunit' }),
	of('nuget', 'common', 'Moq', { slug: 'moq' }),
	of('nuget', 'common', 'Microsoft.ML.OnnxRuntime', { slug: 'microsoft-ml-onnxruntime', icon: 'onnx' }),
	of('nuget', 'common', 'PuppeteerSharp', { slug: 'puppeteersharp', icon: 'puppeteer' }),
	of('nuget', 'common', 'Microsoft.Playwright', { slug: 'microsoft-playwright' }),
	of('nuget', 'common', 'Microsoft.PowerShell.SDK', { slug: 'microsoft-powershell-sdk', icon: 'dotnet' }),
	of('nuget', 'common', 'Microsoft.Build', { slug: 'microsoft-build', icon: 'dotnet' }),
	of('nuget', 'common', 'Microsoft.IO.RecyclableMemoryStream', { slug: 'microsoft-io-recyclablememorystream', icon: 'dotnet' }),
	of('nuget', 'common', 'Microsoft.Bcl.AsyncInterfaces', { slug: 'microsoft-bcl-asyncinterfaces', icon: 'dotnet' }),
	of('nuget', 'desktop', 'Avalonia', { slug: 'avalonia', icon: 'avaloniaui' }),
	of('nuget', 'desktop', 'Microsoft.WindowsAppSDK', { slug: 'microsoft-windowsappsdk', icon: 'dotnet' }),
	of('nuget', 'desktop', 'Microsoft.Web.WebView2', { slug: 'microsoft-web-webview2', icon: 'dotnet' }),
	of('nuget', 'desktop', 'CefSharp.Common', { slug: 'cefsharp-common' }),
	of('nuget', 'mobile', 'Microsoft.Maui.Controls', { slug: 'microsoft-maui-controls', icon: 'dotnet' }),
	of('nuget', 'mobile', 'Xamarin.Forms', { slug: 'xamarin-forms', excluded: replaced('2024-05-01에 지원이 끝났다', '.NET MAUI') }),

	// 서버로 띄워 쓰는 인프라·운영 도구와 데이터베이스(쿠버네티스, Grafana, Loki, n8n 등). 2026-12-23에 더했다.
	// 등록 이름이 저장소 주소라서(github.com/docker/docker) 화면에는 제품 이름(label)을 적는다.
	// 버전은 패키지 저장소에 올라온 것을 따른다. Go 모듈은 태그, n8n은 npm, Airflow는 PyPI의 버전이다.
	of('go', 'infra', 'k8s.io/kubernetes', {
		slug: 'kubernetes',
		icon: 'kubernetes',
		label: 'Kubernetes',
		vendor: [
			{
				kind: 'cve',
				// Kubernetes 보안 대응 위원회의 CVE 발급 기관 번호.
				source: 'a6081bf6-c852-4425-ad4f-a67919267565',
				products: [
					'Kubernetes',
					'kubelet',
					'kube-apiserver',
					'kube-controller-manager',
					'kube-scheduler',
					'kube-proxy',
					'kubectl',
					'kubeadm'
				]
			}
		]
	}),
	of('go', 'infra', 'github.com/kubernetes/dashboard', { slug: 'kubernetes-dashboard', icon: 'kubernetes', label: 'Kubernetes Dashboard', excluded: stopped('v1.10.1(2018)', '7.14.0') }),
	of('go', 'infra', 'github.com/k3s-io/k3s', { slug: 'k3s', icon: 'k3s', label: 'K3s', excluded: stopped('v1.21.9(2022)', 'v1.37.4') }),
	of('go', 'infra', 'github.com/rancher/rancher', { slug: 'rancher', icon: 'rancher', label: 'Rancher', excluded: stopped('v2.2.13(2020)', 'v2.16.0') }),
	of('go', 'infra', 'helm.sh/helm', { slug: 'helm', icon: 'helm', label: 'Helm' }),
	of('go', 'infra', 'github.com/argoproj/argo-cd', { slug: 'argo-cd', icon: 'argo', label: 'Argo CD' }),
	of('go', 'infra', 'github.com/argoproj/argo-workflows', { slug: 'argo-workflows', icon: 'argo', label: 'Argo Workflows' }),
	of('go', 'infra', 'github.com/fluxcd/flux2', { slug: 'flux', icon: 'flux', label: 'Flux' }),
	of('go', 'infra', 'github.com/tektoncd/pipeline', { slug: 'tekton-pipeline', icon: 'tekton', label: 'Tekton Pipelines' }),
	of('go', 'infra', 'istio.io/istio', { slug: 'istio', icon: 'istio', label: 'Istio' }),
	of('go', 'infra', 'github.com/cilium/cilium', { slug: 'cilium', icon: 'cilium', label: 'Cilium' }),
	of('go', 'infra', 'github.com/coredns/coredns', { slug: 'coredns', label: 'CoreDNS' }),
	of('go', 'infra', 'github.com/cert-manager/cert-manager', { slug: 'cert-manager', label: 'cert-manager' }),
	of('go', 'infra', 'github.com/external-secrets/external-secrets', {
		slug: 'external-secrets',
		label: 'External Secrets Operator',
		github: { repository: 'external-secrets/external-secrets' },
		vendor: [{ kind: 'github', repository: 'external-secrets/external-secrets', products: ['external-secrets', 'providers/v1/onepasswordsdk'] }]
	}),
	of('go', 'infra', 'github.com/kyverno/kyverno', { slug: 'kyverno', label: 'Kyverno' }),
	of('go', 'infra', 'github.com/open-policy-agent/opa', { slug: 'opa', label: 'Open Policy Agent' }),
	of('go', 'infra', 'github.com/kedacore/keda', { slug: 'keda', label: 'KEDA' }),
	of('go', 'infra', 'github.com/envoyproxy/gateway', { slug: 'envoy-gateway', icon: 'envoyproxy', label: 'Envoy Gateway' }),
	of('go', 'infra', 'knative.dev/serving', { slug: 'knative-serving', icon: 'knative', label: 'Knative Serving' }),
	of('go', 'infra', 'github.com/crossplane/crossplane', { slug: 'crossplane', label: 'Crossplane' }),
	of('go', 'infra', 'kubevirt.io/kubevirt', { slug: 'kubevirt', label: 'KubeVirt' }),
	of('go', 'infra', 'github.com/containerd/containerd', { slug: 'containerd', icon: 'containerd', label: 'containerd' }),
	of('go', 'infra', 'github.com/opencontainers/runc', { slug: 'runc', icon: 'opencontainersinitiative', label: 'runc' }),
	of('go', 'infra', 'github.com/containers/podman', { slug: 'podman', icon: 'podman', label: 'Podman' }),
	of('go', 'infra', 'github.com/cri-o/cri-o', { slug: 'cri-o', label: 'CRI-O' }),
	of('go', 'infra', 'github.com/moby/buildkit', { slug: 'buildkit', icon: 'docker', label: 'BuildKit' }),
	of('go', 'infra', 'github.com/docker/cli', { slug: 'docker-cli', icon: 'docker', label: 'Docker CLI' }),
	of('go', 'infra', 'github.com/docker/compose', { slug: 'docker-compose', icon: 'docker', label: 'Docker Compose' }),
	of('go', 'infra', 'github.com/goharbor/harbor', {
		slug: 'harbor',
		icon: 'harbor',
		label: 'Harbor',
		github: { repository: 'goharbor/harbor' },
		vendor: [{ kind: 'github', repository: 'goharbor/harbor', products: ['Harbor'] }]
	}),
	of('go', 'infra', 'github.com/aquasecurity/trivy', { slug: 'trivy', icon: 'trivy', label: 'Trivy' }),
	of('go', 'infra', 'github.com/sigstore/cosign', { slug: 'cosign', label: 'Cosign' }),
	of('go', 'infra', 'github.com/grafana/grafana', {
		slug: 'grafana',
		icon: 'grafana',
		label: 'Grafana',
		github: { repository: 'grafana/grafana' },
		// Enterprise에만 있는 기능의 취약점은 공개된 Grafana에 해당하지 않아 넣지 않는다.
		vendor: [
			{
				kind: 'cve',
				source: 'security@grafana.com',
				products: [
					'Grafana',
					'Grafana OSS',
					'grafana/grafana',
					'Grafana OSS and Enterprise',
					'Grafana Alerting',
					'Grafana Correlations'
				]
			}
		]
	}),
	of('go', 'infra', 'github.com/grafana/loki', { slug: 'loki', icon: 'grafana', label: 'Grafana Loki', excluded: stopped('v6.7.8(2019)', 'v3.7.11') }),
	of('go', 'infra', 'github.com/grafana/tempo', { slug: 'tempo', icon: 'grafana', label: 'Grafana Tempo', excluded: stopped('v1.5.0(2022)', 'v3.1.2') }),
	of('go', 'infra', 'github.com/grafana/mimir', { slug: 'mimir', icon: 'grafana', label: 'Grafana Mimir', excluded: stopped('v1.10.0(2021)', '3.2.7') }),
	of('go', 'infra', 'github.com/prometheus/prometheus', { slug: 'prometheus', icon: 'prometheus', label: 'Prometheus', excluded: stopped('v2.5.0(2018)', 'v3.17.0') }),
	of('go', 'infra', 'github.com/prometheus/alertmanager', { slug: 'alertmanager', icon: 'prometheus', label: 'Alertmanager' }),
	of('go', 'infra', 'github.com/thanos-io/thanos', { slug: 'thanos', icon: 'thanos', label: 'Thanos' }),
	of('go', 'database', 'github.com/VictoriaMetrics/VictoriaMetrics', { slug: 'victoriametrics', icon: 'victoriametrics', label: 'VictoriaMetrics' }),
	of('go', 'infra', 'github.com/jaegertracing/jaeger', {
		slug: 'jaeger',
		icon: 'jaeger',
		label: 'Jaeger',
		github: { repository: 'jaegertracing/jaeger' },
		vendor: [{ kind: 'github', repository: 'jaegertracing/jaeger', products: ['jaeger', 'jaeger-ui'] }]
	}),
	of('go', 'infra', 'go.opentelemetry.io/collector', { slug: 'opentelemetry-collector', icon: 'opentelemetry', label: 'OpenTelemetry Collector' }),
	of('go', 'infra', 'github.com/elastic/beats', {
		slug: 'elastic-beats',
		icon: 'beats',
		label: 'Elastic Beats',
		github: { repository: 'elastic/beats' },
		vendor: [
			cve(
				'security@elastic.co',
				'Beats',
				'Auditbeat',
				'Filebeat',
				'Heartbeat',
				'Metricbeat',
				'Packetbeat',
				'Winlogbeat'
			)
		]
	}),
	of('go', 'database', 'github.com/influxdata/influxdb', { slug: 'influxdb', icon: 'influxdb', label: 'InfluxDB' }),
	of('go', 'infra', 'github.com/influxdata/telegraf', { slug: 'telegraf', icon: 'influxdb', label: 'Telegraf' }),
	of('go', 'infra', 'github.com/traefik/traefik', { slug: 'traefik', icon: 'traefikproxy', label: 'Traefik' }),
	of('go', 'infra', 'github.com/caddyserver/caddy', { slug: 'caddy', icon: 'caddy', label: 'Caddy' }),
	of('go', 'database', 'go.etcd.io/etcd', { slug: 'etcd', icon: 'etcd', label: 'etcd' }),
	of('go', 'infra', 'github.com/hashicorp/consul', {
		slug: 'consul',
		icon: 'consul',
		label: 'Consul',
		github: { repository: 'hashicorp/consul' },
		vendor: [cve(HASHICORP, 'Consul')]
	}),
	of('go', 'infra', 'github.com/hashicorp/nomad', {
		slug: 'nomad',
		icon: 'nomad',
		label: 'Nomad',
		github: { repository: 'hashicorp/nomad' },
		vendor: [cve(HASHICORP, 'Nomad')]
	}),
	of('go', 'infra', 'github.com/hashicorp/terraform', { slug: 'terraform', icon: 'terraform', label: 'Terraform' }),
	of('go', 'infra', 'github.com/hashicorp/packer', { slug: 'packer', icon: 'packer', label: 'Packer' }),
	of('go', 'database', 'github.com/cockroachdb/cockroach', { slug: 'cockroachdb', icon: 'cockroachlabs', label: 'CockroachDB', excluded: stopped('v20.1.17(2021)', 'v26.2.15') }),
	of('go', 'database', 'github.com/pingcap/tidb', { slug: 'tidb', icon: 'tidb', label: 'TiDB', excluded: stopped('v2.0.11(2019)', 'v8.5.8') }),
	of('go', 'database', 'vitess.io/vitess', { slug: 'vitess', icon: 'vitess', label: 'Vitess', excluded: stopped('v2.1.1(2017)', 'v24.0.6') }),
	of('go', 'database', 'github.com/milvus-io/milvus', { slug: 'milvus', icon: 'milvus', label: 'Milvus', excluded: stopped('v1.1.1(2021)', 'v3.0.8') }),
	of('go', 'database', 'github.com/weaviate/weaviate', { slug: 'weaviate', label: 'Weaviate' }),
	of('go', 'infra', 'code.gitea.io/gitea', {
		slug: 'gitea',
		icon: 'gitea',
		label: 'Gitea',
		github: { repository: 'go-gitea/gitea', modules: ['gitea.dev', 'github.com/go-gitea/gitea'] },
		vendor: [{ kind: 'github', repository: 'go-gitea/gitea', products: ['Gitea', 'gitea/gitea', 'go-gitea/gitea'] }]
	}),
	of('go', 'infra', 'github.com/portainer/portainer', { slug: 'portainer', icon: 'portainer', label: 'Portainer', excluded: stopped('v0.10.1(2016)', '2.45.6') }),
	of('go', 'infra', 'github.com/gravitational/teleport', { slug: 'teleport', label: 'Teleport', excluded: stopped('v4.3.10(2021)', 'v18.11.10') }),
	of('go', 'infra', 'tailscale.com', { slug: 'tailscale', icon: 'tailscale', label: 'Tailscale' }),
	of('go', 'infra', 'github.com/dexidp/dex', { slug: 'dex', label: 'Dex', excluded: stopped('v2.13.0(2018)', 'v2.46.1') }),
	of('go', 'infra', 'github.com/ory/hydra', {
		slug: 'ory-hydra',
		icon: 'ory',
		label: 'Ory Hydra',
		github: { repository: 'ory/hydra' },
		vendor: github('ory/hydra')
	}),
	of('go', 'infra', 'github.com/ory/kratos', {
		slug: 'ory-kratos',
		icon: 'ory',
		label: 'Ory Kratos',
		github: { repository: 'ory/kratos' },
		vendor: github('ory/kratos')
	}),
	of('go', 'infra', 'github.com/authelia/authelia', { slug: 'authelia', icon: 'authelia', label: 'Authelia' }),
	of('go', 'infra', 'github.com/pocketbase/pocketbase', { slug: 'pocketbase', icon: 'pocketbase', label: 'PocketBase' }),
	of('go', 'infra', 'github.com/ollama/ollama', { slug: 'ollama', icon: 'ollama', label: 'Ollama' }),
	of('go', 'infra', 'github.com/gohugoio/hugo', { slug: 'hugo', icon: 'hugo', label: 'Hugo' }),
	of('go', 'infra', 'github.com/rclone/rclone', { slug: 'rclone', icon: 'rclone', label: 'Rclone' }),
	of('go', 'infra', 'github.com/syncthing/syncthing', {
		slug: 'syncthing',
		icon: 'syncthing',
		label: 'Syncthing',
		github: { repository: 'syncthing/syncthing' },
		vendor: [{ kind: 'github', repository: 'syncthing/syncthing', products: ['Syncthing'] }]
	}),

	of('npm', 'infra', 'n8n', { icon: 'n8n' }),
	of('npm', 'infra', 'node-red', { icon: 'nodered', label: 'Node-RED' }),
	of('npm', 'infra', 'verdaccio', { icon: 'verdaccio', label: 'Verdaccio' }),
	of('npm', 'infra', '@strapi/strapi', { icon: 'strapi', label: 'Strapi' }),
	of('npm', 'infra', 'directus', { icon: 'directus', label: 'Directus' }),
	of('npm', 'infra', 'ghost', { icon: 'ghost', label: 'Ghost' }),
	of('npm', 'infra', 'payload', { icon: 'payloadcms', label: 'Payload CMS' }),
	of('npm', 'infra', 'code-server', { icon: 'coder' }),
	of('npm', 'infra', 'flowise', { label: 'Flowise' }),
	of('npm', 'infra', 'nocodb', {
		label: 'NocoDB',
		github: { repository: 'nocodb/nocodb' },
		vendor: github('nocodb/nocodb')
	}),
	of('npm', 'infra', '@backstage/backend-defaults', { icon: 'backstage', label: 'Backstage' }),

	of('pypi', 'infra', 'apache-airflow', { icon: 'apacheairflow', label: 'Apache Airflow' }),
	of('pypi', 'infra', 'ansible-core', { icon: 'ansible', label: 'Ansible Core' }),
	of('pypi', 'infra', 'ansible', { icon: 'ansible', label: 'Ansible' }),
	of('pypi', 'infra', 'salt', { icon: 'saltproject', label: 'Salt' }),
	of('pypi', 'infra', 'jupyterhub', { icon: 'jupyter', label: 'JupyterHub' }),
	of('pypi', 'infra', 'apache-superset', { icon: 'apachesuperset', label: 'Apache Superset' }),
	of('pypi', 'infra', 'vllm', { label: 'vLLM' }),
	of('pypi', 'infra', 'open-webui', { label: 'Open WebUI' }),
	of('pypi', 'infra', 'langflow', { icon: 'langflow', label: 'Langflow' }),
	of('pypi', 'infra', 'sentry', { icon: 'sentry', label: 'Sentry', excluded: stopped('23.7.1(2023)', '26.12.2') }),
	of('pypi', 'infra', 'dagster', { label: 'Dagster' }),
	of('pypi', 'infra', 'prefect', { icon: 'prefect', label: 'Prefect' }),
	of('pypi', 'infra', 'bentoml', { icon: 'bentoml', label: 'BentoML' }),
	of('pypi', 'infra', 'locust', { label: 'Locust' }),
	of('pypi', 'database', 'pgadmin4', { icon: 'postgresql', label: 'pgAdmin 4' }),
	of('pypi', 'infra', 'homeassistant', { icon: 'homeassistant', label: 'Home Assistant' }),
	of('pypi', 'infra', 'matrix-synapse', { icon: 'matrix', label: 'Synapse' }),
	of('pypi', 'infra', 'label-studio', { label: 'Label Studio' }),
	of('pypi', 'infra', 'wagtail', { icon: 'wagtail', label: 'Wagtail' }),
	of('pypi', 'infra', 'django-cms', { icon: 'django', label: 'django CMS' }),
	of('pypi', 'infra', 'pyspark', { icon: 'apachespark', label: 'PySpark' }),
	of('pypi', 'infra', 'localstack', { label: 'LocalStack' }),
	of('pypi', 'infra', 'netbox', { label: 'NetBox' }),

	of('maven', 'infra', 'org.keycloak:keycloak-services', {
		label: 'Keycloak',
		slug: 'keycloak',
		icon: 'keycloak',
		family: [
			'org.keycloak:keycloak-core'
		]
	}),
	of('maven', 'database', 'org.apache.solr:solr-core', { slug: 'solr-core', icon: 'apachesolr', label: 'Apache Solr' }),
	of('maven', 'infra', 'org.apache.hadoop:hadoop-common', { slug: 'hadoop-common', icon: 'apachehadoop', label: 'Apache Hadoop' }),
	of('maven', 'infra', 'org.apache.spark:spark-core_2.13', { slug: 'spark-core', icon: 'apachespark', label: 'Apache Spark' }),
	of('maven', 'infra', 'org.apache.flink:flink-runtime', { slug: 'flink-runtime', icon: 'apacheflink', label: 'Apache Flink' }),
	of('maven', 'infra', 'org.apache.dubbo:dubbo', { slug: 'dubbo', label: 'Apache Dubbo' }),
	of('maven', 'infra', 'org.apache.pulsar:pulsar-broker', { slug: 'pulsar-broker', icon: 'apachepulsar', label: 'Apache Pulsar' }),
	of('maven', 'database', 'org.apache.cassandra:cassandra-all', { slug: 'cassandra', icon: 'apachecassandra', label: 'Apache Cassandra' }),
	of('maven', 'infra', 'org.apache.activemq:activemq-broker', { slug: 'activemq-broker', icon: 'apache', label: 'Apache ActiveMQ' }),
	of('maven', 'database', 'org.opensearch:opensearch', { slug: 'opensearch', icon: 'opensearch', label: 'OpenSearch' }),
	of('maven', 'database', 'com.hazelcast:hazelcast', { slug: 'hazelcast', label: 'Hazelcast' }),
	of('maven', 'infra', 'com.alibaba.nacos:nacos-common', { slug: 'nacos-common', label: 'Nacos' }),
	of('maven', 'infra', 'org.graylog2:graylog2-server', { slug: 'graylog-server', icon: 'graylog', label: 'Graylog' }),
	of('maven', 'infra', 'org.apache.nifi:nifi-web-api', { slug: 'nifi-web-api', icon: 'apachenifi', label: 'Apache NiFi' }),
	of('maven', 'infra', 'org.apache.rocketmq:rocketmq-broker', { slug: 'rocketmq-broker', icon: 'apacherocketmq', label: 'Apache RocketMQ' }),
	of('maven', 'infra', 'org.apache.zeppelin:zeppelin-server', { slug: 'zeppelin-server', icon: 'apache', label: 'Apache Zeppelin' }),
	of('maven', 'database', 'org.apache.hive:hive-exec', { slug: 'hive-exec', icon: 'apachehive', label: 'Apache Hive' }),
	of('maven', 'database', 'org.neo4j:neo4j', { slug: 'neo4j', icon: 'neo4j', label: 'Neo4j' }),
	of('maven', 'database', 'io.trino:trino-main', { slug: 'trino', icon: 'trino', label: 'Trino' }),
	of('maven', 'infra', 'org.sonarsource.sonarqube:sonar-server', { slug: 'sonarqube-server', icon: 'sonarqubeserver', label: 'SonarQube', excluded: stopped('7.2.1(2018)', '26.12.0') }),
	of('maven', 'infra', 'io.debezium:debezium-core', { slug: 'debezium-core', label: 'Debezium' })
];

/** 주소에 쓰는 이름. 저장소 종류가 주소에 들어가지 않아서 대상끼리 겹치면 안 된다. */
export const slugOf = (target: Target): string => target.slug ?? target.name;

/** 주소 끝이 파일 확장자처럼 보이면 웹 서버가 HTML이 아닌 파일로 내보낸다(/en/system.text.json). */
const FILE_LIKE = /\.(js|mjs|json|xml|txt|svg|png|jpg|css|html|map|ico|webmanifest)$/i;

export function findFileLikeSlugs(list: readonly Target[]): string[] {
	return list.map(slugOf).filter((slug) => FILE_LIKE.test(slug));
}

export function findDuplicateSlugs(list: readonly Target[]): string[] {
	const seen = new Set<string>();
	const duplicates = new Set<string>();
	for (const target of list) {
		const slug = slugOf(target).toLowerCase();
		if (seen.has(slug)) duplicates.add(slug);
		seen.add(slug);
	}
	return [...duplicates];
}
