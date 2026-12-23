import type { StackSource } from '#lib/stack/types.ts';

/**
 * 내 스택 점검이 파일에 적힌 이름을 SETO의 대상(seto.config.ts)으로 잇는 표.
 * 대상의 name과 같은 이름은 여기에 적지 않아도 이어진다. 값은 대상의 주소 이름(slug)이다.
 *
 * 틀리게 잇는 것이 잇지 못하는 것보다 나쁘다. 버전 번호가 그 대상과 같다고 확인한 이름만 적는다.
 */

/**
 * 설치하면 본체도 같은 번호로 함께 설치되는 패키지.
 * 대상의 family와 related라도 여기에 없으면 본체의 버전으로 읽지 않는다. log4j-api만 쓰는 곳에는
 * log4j-core가 없고, lodash-es는 lodash와 다른 패키지다.
 */
export const packageAliases: Partial<Record<StackSource, Record<string, string>>> = {
	npm: {
		'react-dom': 'react',
		'react-router-dom': 'react-router',
		'@react-router/node': 'react-router',
		'@react-router/express': 'react-router',
		'@nestjs/common': 'nestjs'
	},
	maven: {
		'org.springframework:spring-context': 'spring-framework',
		'org.springframework:spring-beans': 'spring-framework',
		'org.springframework:spring-expression': 'spring-framework',
		'org.springframework:spring-aop': 'spring-framework',
		'org.springframework:spring-webmvc': 'spring-framework',
		'org.springframework:spring-web': 'spring-framework',
		'org.springframework:spring-webflux': 'spring-framework',
		'org.springframework:spring-jdbc': 'spring-framework',
		'org.springframework:spring-messaging': 'spring-framework',
		'org.springframework:spring-websocket': 'spring-framework',
		'org.springframework:spring-context-support': 'spring-framework',
		'org.springframework:spring-jms': 'spring-framework',
		'org.springframework:spring-tx': 'spring-framework',
		'org.springframework:spring-orm': 'spring-framework',
		'org.springframework:spring-test': 'spring-framework',
		'org.springframework:spring-framework-bom': 'spring-framework',
		'org.springframework.security:spring-security-web': 'spring-security',
		'org.springframework.security:spring-security-config': 'spring-security',
		'org.springframework.security:spring-security-oauth2-client': 'spring-security',
		'org.springframework.security:spring-security-oauth2-resource-server': 'spring-security',
		'org.springframework.security:spring-security-bom': 'spring-security',
		'org.springframework.boot:spring-boot-dependencies': 'spring-boot',
		'org.springframework.boot:spring-boot-autoconfigure': 'spring-boot',
		'org.springframework.boot:spring-boot-actuator': 'spring-boot',
		'org.springframework.boot:spring-boot-actuator-autoconfigure': 'spring-boot',
		'org.springframework.boot:spring-boot-devtools': 'spring-boot',
		'org.springframework.boot:spring-boot-docker-compose': 'spring-boot',
		'org.springframework.boot:spring-boot-testcontainers': 'spring-boot',
		'com.fasterxml.jackson.dataformat:jackson-dataformat-xml': 'jackson',
		'io.netty:netty-all': 'netty',
		'io.netty:netty-codec-http': 'netty',
		'io.netty:netty-handler': 'netty',
		'org.apache.poi:poi-ooxml': 'poi',
		'org.apache.tomcat.embed:tomcat-embed-core': 'tomcat',
		'org.apache.tomcat:tomcat-catalina': 'tomcat',
		'org.apache.kafka:kafka_2.12': 'kafka',
		'org.apache.kafka:kafka_2.13': 'kafka',
		'org.apache.spark:spark-core_2.12': 'spark-core',
		'org.apache.spark:spark-sql_2.12': 'spark-core',
		'org.apache.spark:spark-sql_2.13': 'spark-core'
	},
	pypi: { 'psycopg2-binary': 'psycopg2' }
};

/** 이름의 앞부분이 이것과 같으면 그 대상이다. 스타터는 모두 같은 번호로 나오고 spring-boot를 가져온다. */
export const packagePrefixes: Partial<Record<StackSource, Record<string, string>>> = {
	maven: { 'org.springframework.boot:spring-boot-starter': 'spring-boot' }
};

/** 가져오면 그룹의 버전을 정해 주는 POM(BOM). 버전 없이 적힌 의존성은 그룹이 여기에 있을 때만 읽는다. */
export const mavenBoms: Record<string, string> = {
	'org.springframework.boot:spring-boot-starter-parent': 'org.springframework.boot',
	'org.springframework.boot:spring-boot-dependencies': 'org.springframework.boot',
	'org.springframework:spring-framework-bom': 'org.springframework',
	'org.springframework.security:spring-security-bom': 'org.springframework.security',
	'org.apache.logging.log4j:log4j-bom': 'org.apache.logging.log4j',
	'io.netty:netty-bom': 'io.netty',
	'com.fasterxml.jackson:jackson-bom': 'com.fasterxml.jackson.core'
};

/**
 * 스프링 부트와 함께 자주 가져오는 BOM이, 부트의 BOM도 정하는 것 가운데 무엇의 버전을 정하는지.
 * Maven Central에 나온 버전을 모두 풀어 겹치는 그룹을 적었다. 여기에 없는 BOM은 무엇을 정하는지 모르는 것으로 본다.
 */
export const overlappingGroups: Record<string, string[]> = {
	'org.springframework.cloud:spring-cloud-dependencies': [
		'com.google.api.grpc',
		'com.google.code.gson',
		'com.google.guava',
		'com.google.protobuf',
		'com.hazelcast',
		'com.squareup.okhttp3',
		'io.grpc',
		'io.reactivex',
		'io.rest-assured',
		'io.zipkin.brave',
		'io.zipkin.proto3',
		'io.zipkin.reporter2',
		'io.zipkin.zipkin2',
		'joda-time',
		'junit',
		'log4j',
		'org.apache.httpcomponents',
		'org.aspectj',
		'org.assertj',
		'org.mockito',
		'org.skyscreamer',
		'org.springframework.batch',
		'org.springframework.integration',
		'org.springframework.retry',
		'org.springframework.security'
	],
	'org.springframework.ai:spring-ai-bom': [],
	'org.springframework.modulith:spring-modulith-bom': [],
	'org.springframework:spring-framework-bom': ['org.springframework'],
	'org.springframework.security:spring-security-bom': ['org.springframework.security'],
	'org.springframework.data:spring-data-bom': ['org.springframework.data'],
	'io.awspring.cloud:spring-cloud-aws-dependencies': [
		'com.squareup.okhttp3',
		'net.bytebuddy',
		'org.eclipse.angus',
		'org.springframework.retry'
	],
	'com.azure.spring:spring-cloud-azure-dependencies': [],
	'com.fasterxml.jackson:jackson-bom': [
		'com.fasterxml.jackson.core',
		'com.fasterxml.jackson.dataformat',
		'com.fasterxml.jackson.datatype',
		'com.fasterxml.jackson.jakarta.rs',
		'com.fasterxml.jackson.jaxrs',
		'com.fasterxml.jackson.jr',
		'com.fasterxml.jackson.module',
		'com.fasterxml.woodstox',
		'junit',
		'org.codehaus.woodstox'
	],
	'io.netty:netty-bom': [
		'ch.qos.logback',
		'com.google.code.gson',
		'com.google.protobuf',
		'commons-logging',
		'io.netty',
		'junit',
		'log4j',
		'org.apache.logging.log4j',
		'org.hamcrest',
		'org.javassist',
		'org.mockito',
		'org.slf4j'
	],
	'org.apache.logging.log4j:log4j-bom': [
		'biz.aQute.bnd',
		'ch.qos.logback',
		'com.fasterxml.jackson.core',
		'com.fasterxml.jackson.dataformat',
		'com.fasterxml.jackson.module',
		'com.github.spotbugs',
		'com.h2database',
		'com.sun.mail',
		'commons-codec',
		'commons-logging',
		'junit',
		'org.apache.logging',
		'org.apache.logging.log4j',
		'org.apache.maven.plugin-tools',
		'org.hsqldb',
		'org.jspecify',
		'org.mongodb',
		'org.osgi',
		'org.slf4j',
		'org.springframework'
	],
	'org.testcontainers:testcontainers-bom': ['org.testcontainers'],
	'org.junit:junit-bom': [
		'org.junit',
		'org.junit.jupiter',
		'org.junit.platform',
		'org.junit.vintage'
	],
	'org.jetbrains.kotlin:kotlin-bom': ['org.jetbrains.kotlin'],
	'io.micrometer:micrometer-bom': ['io.micrometer'],
	'io.opentelemetry:opentelemetry-bom': ['io.opentelemetry'],
	'io.sentry:sentry-bom': [],
	'de.codecentric:spring-boot-admin-dependencies': []
};

/** Gradle 플러그인 가운데 의존성의 버전을 정하는 것. 값은 대신 읽을 BOM이다. */
export const gradlePlugins: Record<string, string> = {
	'org.springframework.boot': 'org.springframework.boot:spring-boot-dependencies'
};

/** 버전 파일(.nvmrc, .tool-versions)에 쓰는 이름. */
export const toolNames: Record<string, string> = {
	nodejs: 'nodejs',
	node: 'nodejs',
	python: 'python',
	ruby: 'ruby',
	golang: 'go',
	go: 'go',
	java: 'java',
	rust: 'rust',
	php: 'php',
	postgres: 'postgresql',
	redis: 'redis',
	mysql: 'mysql',
	pnpm: 'pnpm',
	yarn: 'yarn',
	terraform: 'terraform',
	helm: 'helm',
	vault: 'vault',
	consul: 'consul',
	hugo: 'hugo'
};

/** Docker 공식 이미지. 다른 레지스트리의 사본(public.ecr.aws/docker/library)도 같은 이름으로 읽는다. */
const officialImages: Record<string, string> = {
	postgres: 'postgresql',
	mysql: 'mysql',
	mariadb: 'mariadb',
	redis: 'redis',
	nginx: 'nginx',
	tomcat: 'tomcat',
	node: 'nodejs',
	python: 'python',
	php: 'php',
	ruby: 'ruby',
	golang: 'go',
	rust: 'rust',
	openjdk: 'java',
	'eclipse-temurin': 'java',
	amazoncorretto: 'java',
	cassandra: 'cassandra',
	solr: 'solr-core',
	neo4j: 'neo4j',
	influxdb: 'influxdb',
	telegraf: 'telegraf',
	traefik: 'traefik',
	caddy: 'caddy',
	consul: 'consul',
	vault: 'vault',
	nats: 'nats-server',
	ghost: 'ghost',
	jetty: 'jetty',
	flink: 'flink-runtime',
	spark: 'spark-core',
	docker: 'docker',
	mongo: 'mongodb',
	elasticsearch: 'elasticsearch',
	rabbitmq: 'rabbitmq'
};

/** Bitnami가 다시 묶은 이미지. 태그 앞부분이 원래 제품의 버전이다. */
const bitnamiImages: Record<string, string> = {
	postgresql: 'postgresql',
	mysql: 'mysql',
	mariadb: 'mariadb',
	redis: 'redis',
	nginx: 'nginx',
	tomcat: 'tomcat',
	node: 'nodejs',
	python: 'python',
	'php-fpm': 'php',
	ruby: 'ruby',
	golang: 'go',
	kafka: 'kafka',
	cassandra: 'cassandra',
	solr: 'solr-core',
	neo4j: 'neo4j',
	etcd: 'etcd',
	consul: 'consul',
	vault: 'vault',
	influxdb: 'influxdb',
	nats: 'nats-server',
	grafana: 'grafana',
	keycloak: 'keycloak',
	opensearch: 'opensearch',
	spark: 'spark-core',
	airflow: 'apache-airflow',
	ghost: 'ghost'
};

const underNamespace = (namespace: string, images: Record<string, string>) =>
	Object.fromEntries(Object.entries(images).map(([name, slug]) => [`${namespace}/${name}`, slug]));

/**
 * 이미지 이름과 대상. Docker Hub의 이름은 레지스트리 없이, 다른 곳은 레지스트리부터 적는다.
 * 태그의 앞부분이 그 대상의 버전 번호인 이미지만 적는다.
 */
export const images: Record<string, string> = {
	...officialImages,
	...underNamespace('bitnami', bitnamiImages),
	...underNamespace('bitnamilegacy', bitnamiImages),
	'mysql/mysql-server': 'mysql',
	'nginxinc/nginx-unprivileged': 'nginx',
	'mcr.microsoft.com/dotnet/aspnet': 'dotnet',
	'mcr.microsoft.com/dotnet/runtime': 'dotnet',
	'apache/kafka': 'kafka',
	'apache/kafka-native': 'kafka',
	'docker.elastic.co/elasticsearch/elasticsearch': 'elasticsearch',
	'apache/airflow': 'apache-airflow',
	'apache/superset': 'apache-superset',
	'apache/spark': 'spark-core',
	'apache/flink': 'flink-runtime',
	'apache/hive': 'hive-exec',
	'apache/nifi': 'nifi-web-api',
	'apache/zeppelin': 'zeppelin-server',
	'apache/rocketmq': 'rocketmq-broker',
	'apache/activemq-classic': 'activemq-broker',
	'apachepulsar/pulsar': 'pulsar-broker',
	'opensearchproject/opensearch': 'opensearch',
	'hazelcast/hazelcast': 'hazelcast',
	'trinodb/trino': 'trino',
	'nacos/nacos-server': 'nacos-common',
	'graylog/graylog': 'graylog-server',
	'keycloak/keycloak': 'keycloak',
	'quay.io/keycloak/keycloak': 'keycloak',
	'debezium/connect': 'debezium-core',
	'quay.io/debezium/connect': 'debezium-core',
	'grafana/grafana': 'grafana',
	'grafana/grafana-oss': 'grafana',
	'grafana/grafana-enterprise': 'grafana',
	'prom/alertmanager': 'alertmanager',
	'quay.io/prometheus/alertmanager': 'alertmanager',
	'thanosio/thanos': 'thanos',
	'quay.io/thanos/thanos': 'thanos',
	'victoriametrics/victoria-metrics': 'victoriametrics',
	'jaegertracing/all-in-one': 'jaeger',
	'jaegertracing/jaeger-collector': 'jaeger',
	'jaegertracing/jaeger-query': 'jaeger',
	'otel/opentelemetry-collector': 'opentelemetry-collector',
	'otel/opentelemetry-collector-contrib': 'opentelemetry-collector',
	'elastic/filebeat': 'elastic-beats',
	'elastic/metricbeat': 'elastic-beats',
	'docker.elastic.co/beats/filebeat': 'elastic-beats',
	'docker.elastic.co/beats/metricbeat': 'elastic-beats',
	'quay.io/coreos/etcd': 'etcd',
	'gcr.io/etcd-development/etcd': 'etcd',
	'hashicorp/consul': 'consul',
	'hashicorp/vault': 'vault',
	'hashicorp/nomad': 'nomad',
	'hashicorp/terraform': 'terraform',
	'hashicorp/packer': 'packer',
	'semitechnologies/weaviate': 'weaviate',
	'cr.weaviate.io/semitechnologies/weaviate': 'weaviate',
	'gitea/gitea': 'gitea',
	'oryd/hydra': 'ory-hydra',
	'oryd/kratos': 'ory-kratos',
	'authelia/authelia': 'authelia',
	'ghcr.io/authelia/authelia': 'authelia',
	'ollama/ollama': 'ollama',
	'ghcr.io/gohugoio/hugo': 'hugo',
	'rclone/rclone': 'rclone',
	'syncthing/syncthing': 'syncthing',
	'coredns/coredns': 'coredns',
	'moby/buildkit': 'buildkit',
	'aquasec/trivy': 'trivy',
	'ghcr.io/aquasecurity/trivy': 'trivy',
	'openpolicyagent/opa': 'opa',
	'quay.io/argoproj/argocd': 'argo-cd',
	'goharbor/harbor-core': 'harbor',
	'tailscale/tailscale': 'tailscale',
	'ghcr.io/tailscale/tailscale': 'tailscale',
	'n8nio/n8n': 'n8n',
	'docker.n8n.io/n8nio/n8n': 'n8n',
	'ghcr.io/n8n-io/n8n': 'n8n',
	'nodered/node-red': 'node-red',
	'verdaccio/verdaccio': 'verdaccio',
	'directus/directus': 'directus',
	'codercom/code-server': 'code-server',
	'ghcr.io/coder/code-server': 'code-server',
	'flowiseai/flowise': 'flowise',
	'nocodb/nocodb': 'nocodb',
	'jupyterhub/jupyterhub': 'jupyterhub',
	'quay.io/jupyterhub/jupyterhub': 'jupyterhub',
	'vllm/vllm-openai': 'vllm',
	'ghcr.io/open-webui/open-webui': 'open-webui',
	'langflowai/langflow': 'langflow',
	'prefecthq/prefect': 'prefect',
	'locustio/locust': 'locust',
	'dpage/pgadmin4': 'pgadmin4',
	'homeassistant/home-assistant': 'homeassistant',
	'ghcr.io/home-assistant/home-assistant': 'homeassistant',
	'matrixdotorg/synapse': 'matrix-synapse',
	'ghcr.io/element-hq/synapse': 'matrix-synapse',
	'heartexlabs/label-studio': 'label-studio',
	'localstack/localstack': 'localstack',
	'netboxcommunity/netbox': 'netbox'
};

/** 그 제품이 들어 있지만 태그의 번호가 제품의 버전이 아닌 이미지. 버전을 읽지 않고 고르게 한다. */
export const derivedImages: Record<string, string> = {
	'postgis/postgis': 'postgresql',
	'pgvector/pgvector': 'postgresql',
	'ankane/pgvector': 'postgresql',
	'timescale/timescaledb': 'postgresql',
	'supabase/postgres': 'postgresql',
	'redis/redis-stack': 'redis',
	'redis/redis-stack-server': 'redis',
	'mcr.microsoft.com/dotnet/sdk': 'dotnet'
};
