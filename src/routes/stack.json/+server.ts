import { iconRefs } from '#lib/server/icons.ts';
import { readLockstep, readSiteIndex } from '#lib/server/site-index.ts';
import { buildCatalog } from '#lib/server/stack-catalog.ts';
import { targets } from '../../../seto.config.ts';

export const prerender = true;

/** 내 스택 점검이 파일에 적힌 이름을 제품으로 잇는 표. 점검을 시작할 때만 받는다. */
export async function GET(): Promise<Response> {
	const { packages, icons } = await readSiteIndex();
	const products = packages.map(({ slug, name, ecosystem, role, icon, latest }) => ({
		slug,
		name,
		ecosystem,
		role,
		icon,
		latest
	}));
	return Response.json(
		buildCatalog(targets, products, iconRefs(icons), await readLockstep(packages))
	);
}
