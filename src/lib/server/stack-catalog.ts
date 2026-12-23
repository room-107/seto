import type { BrandIconRef } from '#lib/data/types.ts';
import { nameKey, type Names, type StackCatalog, type StackProduct } from '#lib/stack/catalog.ts';
import type { StackSource } from '#lib/stack/types.ts';
import { byName } from '#lib/view/packages.ts';
import type { Target } from '../../../seto.config.ts';
import { slugOf } from '../../../seto.config.ts';
import {
	derivedImages,
	images,
	packageAliases,
	packagePrefixes,
	toolNames
} from '../../../stack.config.ts';

const isSource = (ecosystem: string): ecosystem is StackSource => ecosystem !== 'db';

/**
 * 설정에서 이름표를 만든다. 공개하지 않는 대상(products에 없는 것)은 뺀다.
 * lockstep은 대상마다 같은 번호로 함께 배포되어 버전 표에 건수가 있는 관련 패키지다.
 */
export function buildCatalog(
	targets: readonly Target[],
	products: StackProduct[],
	icons: Record<string, BrandIconRef>,
	lockstep: ReadonlyMap<string, string[]>
): StackCatalog {
	const published = new Set(products.map(({ slug }) => slug));
	const names: Names = {};
	const prefixes: Names = {};
	const members: Names = {};
	const add = (table: Names, source: StackSource, name: string, slug: string) => {
		if (published.has(slug)) (table[source] ??= {})[nameKey(source, name)] = slug;
	};

	for (const target of targets) {
		const { ecosystem } = target;
		if (!isSource(ecosystem)) continue;
		const slug = slugOf(target);
		for (const name of [...(target.family ?? []), ...(lockstep.get(slug) ?? [])]) {
			add(members, ecosystem, name, slug);
		}
	}
	// 다른 대상의 관련 패키지이면서 자기 표가 있는 패키지는 자기 표로 잇는다.
	for (const target of targets) {
		if (isSource(target.ecosystem)) add(names, target.ecosystem, target.name, slugOf(target));
	}
	const addAll = (table: Names, entries: Names) => {
		for (const [source, list] of Object.entries(entries) as [
			StackSource,
			Record<string, string>
		][]) {
			for (const [name, slug] of Object.entries(list)) add(table, source, name, slug);
		}
	};
	addAll(names, packageAliases);
	addAll(names, { docker: images, runtime: toolNames });
	addAll(prefixes, packagePrefixes);

	return {
		// 스택 추가의 목록은 이름으로 찾는 곳이다.
		products: products.toSorted(byName),
		icons,
		names,
		prefixes,
		members,
		derived: Object.fromEntries(
			Object.entries(derivedImages).filter(([, slug]) => published.has(slug))
		)
	};
}
