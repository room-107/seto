import type { EcosystemId } from '#lib/data/types.ts';
import type { LanguageId, RoleId } from '#lib/roles.ts';

/**
 * 수집 대상. 한 줄을 추가하면 수집부터 화면까지 반영된다.
 * - name: 저장소에 등록된 이름
 * - label: 화면에 적는 이름. 저장소의 이름이 제품 이름과 다를 때만 쓴다(Go의 표준 라이브러리는 stdlib다)
 * - slug: 주소에 쓰는 이름(/ko/next). 없으면 name. 모든 대상에서 겹치면 안 된다
 * - role: 메인 목록의 역할 필터에 쓰는 분류
 * - icon: simple-icons의 slug. 없으면 SETO 로고
 * - related: 같은 프로젝트가 따로 배포하는 패키지. 같은 화면의 "관련 패키지"에 따로 보여준다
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
	db?: DbSource;
	/** 검증을 통과하지 못해 사이트에 내보내지 않는 이유. 이 줄을 지우면 다시 공개된다. */
	excluded?: string;
};

/**
 * 데이터베이스·서버를 수집하는 방법.
 * - releases: endoflife.date release-data의 제품 이름
 * - series: 버전 계열을 나누는 자리. PostgreSQL은 10부터 첫 자리, 그 전은 두 자리다. Node.js는 1부터 첫 자리다
 * - cpes: NVD에서 CVE 번호를 찾을 때 쓰는 CPE(제조사:제품)
 * - cnas: 그 제품의 CVE를 내는 기관. keyword가 있으면 그 말이 든 것만 찾는다
 * - products: CVE 기록의 affected에서 이 제품으로 볼 이름
 * - advisoryHost: 제조사 공지로 볼 참고 링크의 호스트
 */
export type DbSource = {
	releases: string;
	series: 'major' | 'minor' | 'postgresql' | 'nodejs';
	/** 영향 범위의 경계를 시험판(3.14.0a1)으로 적는 제품. 시험판 표시를 떼고 읽는다. */
	prereleaseBounds?: boolean;
	/**
	 * 영향 범위를 CVE 기록 대신 얻는 곳. Node.js는 CVE 기록에 계열만 적혀 있고, Ruby는 같이 든
	 * 기본 라이브러리의 취약점이 그 라이브러리 이름으로만 올라 있어서 각자의 취약점 목록을 쓴다.
	 */
	feed?: 'nodejs-core' | 'ruby-advisory-db';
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
	related?: string[]
): Target => ({ ecosystem: 'npm', name, role, icon, related });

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
	options: { slug?: string; icon?: string } = {}
): Target => ({ ecosystem, role, name, ...options });

const pypi = (role: RoleId, name: string, icon?: string): Target => ({
	ecosystem: 'pypi',
	name,
	role,
	icon
});

export const targets: Target[] = [
	npm('frontend', 'next', 'nextdotjs'),
	npm('frontend', 'react', 'react', [
		'react-server-dom-webpack',
		'react-server-dom-turbopack',
		'react-server-dom-parcel'
	]),
	npm('frontend', 'react-dom', 'react'),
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
	npm('frontend', '@angular/core', 'angular', [
		'@angular/common',
		'@angular/compiler',
		'@angular/platform-server',
		'@angular/router',
		'@angular/service-worker',
		'@angular/ssr'
	]),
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
	npm('backend', '@nestjs/core', 'nestjs', [
		'@nestjs/common',
		'@nestjs/microservices',
		'@nestjs/platform-fastify',
		'@nestjs/devtools-integration'
	]),
	npm('backend', 'koa', 'koa', ['@koa/router', '@koa/cors']),
	npm('backend', 'hono', 'hono', ['@hono/node-server', '@hono/oauth-providers']),
	npm('backend', 'sequelize', 'sequelize'),
	npm('backend', 'mongoose', 'mongoose'),
	npm('backend', 'multer'),
	npm('backend', 'undici'),
	npm('common', 'vite', 'vite', ['@vitejs/plugin-rsc']),
	npm('common', 'webpack', 'webpack', ['webpack-dev-server', 'webpack-dev-middleware']),
	npm('common', 'axios', 'axios'),
	npm('common', 'lodash', 'lodash', ['lodash-es', 'lodash-amd', 'lodash.template']),
	npm('common', 'socket.io', 'socketdotio', ['socket.io-parser', 'engine.io']),
	npm('common', 'electron', 'electron'),

	maven('org.springframework:spring-webmvc', 'spring'),
	maven('org.springframework:spring-core', 'spring'),
	maven('org.springframework.security:spring-security-core', 'springsecurity'),
	maven('org.springframework.boot:spring-boot', 'springboot'),
	maven('org.apache.tomcat.embed:tomcat-embed-core', 'apachetomcat'),
	maven('com.fasterxml.jackson.core:jackson-databind'),
	maven('org.apache.logging.log4j:log4j-core'),
	maven('io.netty:netty-codec-http'),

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
		role: 'server',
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
		role: 'server',
		excluded:
			'Oracle 공지는 MySQL에 든 curl, OpenSSL의 CVE도 MySQL 취약점으로 적는데, 그 CVE 기록에는 MySQL이 없어 표에서 빠진다',
		icon: 'mysql',
		db: {
			releases: 'mysql',
			series: 'minor',
			cpes: ['oracle:mysql', 'mysql:mysql', 'oracle:mysql_server'],
			cnas: [{ source: 'secalert_us@oracle.com', keyword: 'MySQL Server' }],
			products: ['MySQL Server', 'MySQL'],
			advisoryHost: 'www.oracle.com',
			advisories: 'https://www.oracle.com/security-alerts/'
		}
	},
	{
		ecosystem: 'db',
		name: 'Redis',
		slug: 'redis',
		role: 'server',
		excluded:
			'제조사 공지(GitHub 보안 공지)의 버전 범위가 All, TBD로 적혀 있어 표와 대조할 수 없다',
		icon: 'redis',
		db: {
			releases: 'redis',
			series: 'minor',
			cpes: ['redis:redis', 'redislabs:redis'],
			cnas: [{ source: 'security-advisories@github.com', keyword: 'Redis' }],
			products: ['redis'],
			advisoryHost: 'github.com',
			advisories: 'https://github.com/redis/redis/security/advisories'
		}
	},
	{
		ecosystem: 'db',
		name: 'MongoDB',
		slug: 'mongodb',
		role: 'server',
		excluded:
			'제조사 공지 목록에 영향 버전이 없어 표와 대조할 수 없다',
		icon: 'mongodb',
		db: {
			releases: 'mongodb',
			series: 'minor',
			cpes: ['mongodb:mongodb'],
			cnas: [{ source: 'cna@mongodb.com' }],
			products: ['MongoDB Server', 'MongoDB'],
			advisoryHost: 'jira.mongodb.org',
			advisories: 'https://www.mongodb.com/resources/products/alerts'
		}
	},
	{
		ecosystem: 'db',
		name: 'Elasticsearch',
		slug: 'elasticsearch',
		role: 'server',
		excluded:
			'제조사 공지가 글로만 적혀 있어 자동으로 대조하지 못했다',
		icon: 'elasticsearch',
		db: {
			releases: 'elasticsearch',
			series: 'major',
			cpes: ['elastic:elasticsearch', 'elasticsearch:elasticsearch'],
			cnas: [{ source: 'security@elastic.co', keyword: 'Elasticsearch' }],
			products: ['Elasticsearch'],
			advisoryHost: 'discuss.elastic.co',
			advisories: 'https://discuss.elastic.co/c/announcements/security-announcements/31'
		}
	},
	{
		ecosystem: 'db',
		name: 'nginx',
		slug: 'nginx',
		role: 'server',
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
			cpes: ['php:php'],
			cnas: [{ source: 'security@php.net' }],
			products: ['PHP'],
			advisoryHost: 'github.com',
			advisories: 'https://github.com/php/php-src/security/advisories'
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
			cnas: [],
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
		ecosystem: 'go',
		name: 'stdlib',
		label: 'Go',
		slug: 'go',
		role: 'runtime',
		icon: 'go',
		related: ['toolchain']
	},

	// 모바일 프레임워크. 취약점은 대부분 OS나 앱에 등록돼서 프레임워크에 걸린 건수는 적다.
	{ ecosystem: 'npm', name: 'react-native', role: 'mobile', icon: 'react' },
	{ ecosystem: 'npm', name: 'expo', role: 'mobile', icon: 'expo' },
	{ ecosystem: 'npm', name: '@ionic/core', role: 'mobile', icon: 'ionic' },
	{ ecosystem: 'npm', name: 'cordova-android', role: 'mobile', icon: 'apachecordova' },

	{ ecosystem: 'packagist', name: 'laravel/framework', role: 'backend', icon: 'laravel' },
	{ ecosystem: 'packagist', name: 'symfony/http-foundation', role: 'backend', icon: 'symfony' },
	{ ecosystem: 'rubygems', name: 'rack', role: 'backend' },
	{ ecosystem: 'rubygems', name: 'actionpack', role: 'backend', icon: 'rubyonrails' },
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

	maven('org.springframework:spring-web', 'spring'),
	maven('org.springframework:spring-webflux', 'spring'),
	maven('org.springframework.security:spring-security-web', 'springsecurity'),
	maven('org.springframework.cloud:spring-cloud-gateway-server', 'spring'),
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
	maven('org.apache.kafka:kafka-clients', 'apachekafka'),
	maven('com.thoughtworks.xstream:xstream'),
	maven('com.squareup.okhttp3:okhttp'),
	maven('org.bouncycastle:bcprov-jdk18on'),
	maven('ch.qos.logback:logback-classic'),
	maven('org.eclipse.jetty:jetty-server', 'eclipsejetty'),
	maven('io.undertow:undertow-core'),
	maven('org.apache.shiro:shiro-core', 'apache'),
	maven('org.keycloak:keycloak-core', 'keycloak'),
	maven('org.apache.zookeeper:zookeeper', 'apache'),
	maven('io.netty:netty-handler'),
	maven('com.fasterxml.jackson.core:jackson-core'),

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

	of('rubygems', 'backend', 'activerecord', { icon: 'rubyonrails' }),
	of('rubygems', 'backend', 'activesupport', { icon: 'rubyonrails' }),
	of('rubygems', 'backend', 'actionview', { icon: 'rubyonrails' }),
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
	of('go', 'server', 'github.com/docker/docker', { slug: 'docker', icon: 'docker' }),
	of('go', 'server', 'github.com/hashicorp/vault', { slug: 'vault', icon: 'vault' }),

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
	of('nuget', 'common', 'AutoMapper', { slug: 'automapper' })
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
