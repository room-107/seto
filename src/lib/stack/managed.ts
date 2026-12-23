import type { BomContents } from './bom.ts';
import { version } from './readers/pins.ts';
import type { Declared, ManagedBy } from './types.ts';

/** 버전 없이 적힌 의존성의 버전을 스프링 부트의 BOM에서 찾는다. 다른 것이 정했을 수 있으면 채우지 않는다. */

/** 부트의 그 버전이 정하는 의존성. 모르는 버전이면 undefined다. */
export type LoadBom = (bootVersion: string) => Promise<BomContents | undefined>;

const isContested = (name: string, { contested }: ManagedBy) =>
	contested === 'all' || contested.includes(name) || contested.includes(name.split(':')[0]);

/** 프로젝트에 실제로 쓰이는 버전. 하나로 정할 수 없으면 undefined다. */
export function versionIn(contents: BomContents, name: string, by: ManagedBy): string | undefined {
	const managed = contents.get(name);
	if (!managed) return undefined;
	const { version: found, property, imported } = managed;
	// 부트를 상위 POM으로 쓰면 부트가 직접 적은 버전이 프로젝트가 가져온 BOM보다 먼저다.
	if (isContested(name, by) && !(by.inherited && !imported)) return undefined;
	if (property === undefined || !Object.hasOwn(by.properties, property)) return found;
	const own = by.properties[property];
	return imported === 'other' || !own ? undefined : own;
}

/** 버전 없는 의존성을 BOM의 버전으로 채운다. BOM을 받지 못하면 모르는 채로 둔다. */
export async function fillManaged(declared: Declared[], loadBom: LoadBom): Promise<Declared[]> {
	const versions = new Set(declared.flatMap(({ managedBy }) => managedBy?.boot ?? []));
	const boms = new Map(
		await Promise.all(
			[...versions].map(
				async (boot) => [boot, await loadBom(boot).catch(() => undefined)] as const
			)
		)
	);
	return declared.map(({ managedBy, ...item }) => {
		const contents = managedBy && boms.get(managedBy.boot);
		const found = contents && versionIn(contents, item.name, managedBy);
		return found ? { ...item, written: found, pin: version(found) } : item;
	});
}
