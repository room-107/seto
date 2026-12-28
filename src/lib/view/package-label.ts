import type { PackageSummary } from '#lib/data/types.ts';
import { REGISTRY_NAMES } from '#lib/registries.ts';

type Named = Pick<PackageSummary, 'ecosystem' | 'slug' | 'name'>;

/**
 * 제목에 적는 패키지 이름. npm과 PyPI의 redis처럼 이름이 같은 패키지가 또 있으면 저장소 이름을 붙인다.
 * 검색 결과에서 Redis와 redis는 구별되지 않으므로 대소문자는 가리지 않는다.
 */
export function packageLabel({ ecosystem, slug, name }: Named, packages: readonly Named[]): string {
	const registry = REGISTRY_NAMES[ecosystem];
	const shared = packages.some(
		(other) => other.slug !== slug && other.name.toLowerCase() === name.toLowerCase()
	);
	return registry && shared ? `${name} (${registry})` : name;
}
