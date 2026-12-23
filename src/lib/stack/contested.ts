import { overlappingGroups } from '../../../stack.config.ts';
import type { ManagedBy } from './types.ts';

/** 스프링 부트의 BOM과 다른 BOM이 같은 것의 버전을 정할 때 다투는 범위. */

export type Contested = ManagedBy['contested'];

export const BOOT_BOM = 'org.springframework.boot:spring-boot-dependencies';

/** 그 BOM이 버전을 정하는 그룹. 부트의 BOM과 겹치는 것만 적고, 모르는 BOM이면 all이다. */
export const groupsDecidedBy = (bom: string): Contested =>
	Object.hasOwn(overlappingGroups, bom) ? overlappingGroups[bom] : 'all';

export function joinContested(...parts: Contested[]): Contested {
	const groups = new Set<string>();
	for (const part of parts) {
		if (part === 'all') return part;
		for (const group of part) groups.add(group);
	}
	return [...groups];
}
