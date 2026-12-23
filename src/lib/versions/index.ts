import type { EcosystemId } from '#lib/data/types.ts';
import { composerScheme } from './composer.ts';
import { gemScheme } from './gem.ts';
import { jdkScheme } from './jdk.ts';
import { mavenScheme } from './maven.ts';
import { npmScheme } from './npm.ts';
import { nugetScheme } from './nuget.ts';
import { pep440Scheme } from './pep440.ts';
import { releaseScheme } from './release.ts';
import type { VersionScheme } from './scheme.ts';

export const SCHEMES: Partial<Record<EcosystemId, VersionScheme>> = {
	npm: npmScheme,
	maven: mavenScheme,
	pypi: pep440Scheme,
	// 점 숫자 버전에 JDK 표기(8u432-b06, 17.0.13+11)를 더 읽는다. 화면은 제품마다 다른 규칙을 모른다.
	db: jdkScheme,
	packagist: composerScheme,
	rubygems: gemScheme,
	// 시맨틱 버전에 Grafana의 +security-01 표기를 더 읽는다.
	go: releaseScheme,
	crates: npmScheme,
	nuget: nugetScheme
};
