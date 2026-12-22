import type { EcosystemId } from '#lib/data/types.ts';

/** 패키지 저장소의 이름. 고유한 이름이라 번역하지 않는다. 데이터베이스는 저장소가 없다. */
export const REGISTRY_NAMES: Partial<Record<EcosystemId, string>> = {
	npm: 'npm',
	maven: 'Maven Central',
	pypi: 'PyPI',
	packagist: 'Packagist',
	rubygems: 'RubyGems',
	go: 'pkg.go.dev',
	crates: 'crates.io',
	nuget: 'NuGet'
};
