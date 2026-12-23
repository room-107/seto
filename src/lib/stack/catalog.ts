import type { BrandIconRef, PackageSummary } from '#lib/data/types.ts';
import type { StackSource } from './types.ts';

/** 점검 화면이 받는 목록(/stack.json). 취약점은 들어 있지 않고, 걸린 제품의 데이터만 따로 받는다. */

export type StackProduct = Pick<
	PackageSummary,
	'slug' | 'name' | 'ecosystem' | 'role' | 'icon' | 'latest'
>;

export type Names = Partial<Record<StackSource, Record<string, string>>>;

export type StackCatalog = {
	products: StackProduct[];
	icons: Record<string, BrandIconRef>;
	/** 이름과 버전이 그 제품과 같은 것. 이름마다 제품의 주소 이름이다. */
	names: Names;
	/** 이름의 앞부분이 같으면 그 제품인 것. */
	prefixes: Names;
	/** 그 제품과 같은 번호로 배포되고, 그 제품의 버전 표에 건수가 있는 패키지. */
	members: Names;
	/** 제품이 들어 있지만 태그가 그 제품의 버전이 아닌 이미지. */
	derived: Record<string, string>;
};

/** 저장소마다 같은 것으로 보는 이름을 하나로 맞춘다. */
export function nameKey(source: StackSource, name: string): string {
	switch (source) {
		case 'pypi':
			return name.toLowerCase().replace(/[-_.]+/g, '-');
		case 'nuget':
		case 'packagist':
			return name.toLowerCase();
		case 'go':
			// /v2부터는 경로 끝에 메이저가 붙는다. SETO는 한 제품으로 합쳐 싣는다.
			return name.replace(/\/v\d+$/, '');
		default:
			return name;
	}
}

export type Identity = {
	slug: string;
	/**
	 * same은 버전까지 그 제품과 같다. member는 제품이 같은 버전으로 있어야 그 표에서 판정할 수 있고,
	 * derived는 버전을 알 수 없다.
	 */
	relation: 'same' | 'member' | 'derived';
};

const lookup = (table: Record<string, string> | undefined, name: string) =>
	table && Object.hasOwn(table, name) ? table[name] : undefined;

/** 파일에 적힌 이름이 SETO의 어느 제품인지. 정확히 맞는 이름이 없으면 undefined다. */
export function identify(
	catalog: StackCatalog,
	source: StackSource,
	name: string
): Identity | undefined {
	const key = nameKey(source, name);
	const slug =
		lookup(catalog.names[source], key) ??
		Object.entries(catalog.prefixes[source] ?? {}).find(([prefix]) => key.startsWith(prefix))?.[1];
	if (slug) return { slug, relation: 'same' };
	if (source === 'docker') {
		const derived = lookup(catalog.derived, name);
		return derived ? { slug: derived, relation: 'derived' } : undefined;
	}
	const member = lookup(catalog.members[source], key);
	return member ? { slug: member, relation: 'member' } : undefined;
}
