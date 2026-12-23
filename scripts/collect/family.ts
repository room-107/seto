import { pinFamily } from '#lib/judge/family.ts';
import { isLockstep } from '#lib/judge/lockstep.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import type { Ecosystem, Release, ReleaseList } from './ecosystem.ts';

export type FamilyReleases = { name: string; releases: readonly Release[] };

/**
 * 본체의 버전 목록에 가족 패키지를 같은 번호로 묶는다. 수집과 대조가 같은 목록을 쓴다.
 * 번호를 따로 매기는 패키지를 가족으로 적으면 대부분의 줄에서 조용히 빠지므로, 설정 오류로 멈춘다.
 */
export function withFamily(
	main: string,
	list: ReleaseList,
	members: readonly FamilyReleases[],
	scheme: VersionScheme
): ReleaseList {
	if (!members.length) return list;
	const stable = (releases: readonly Release[]) =>
		releases
			.map((release) => scheme.normalize(release.version))
			.filter((version) => version !== undefined)
			.filter((version) => !scheme.isPrerelease(version));
	const mainStable = new Set(stable(list.releases));
	for (const member of members) {
		if (!isLockstep(stable(member.releases), mainStable)) {
			throw new Error(`${main}: ${member.name}은 같은 번호로 나오지 않아 family로 묶을 수 없다`);
		}
	}
	const versions = members.map(({ name, releases }) => ({
		name,
		versions: releases.map((release) => release.version)
	}));
	return { ...list, releases: pinFamily(list.releases, versions, scheme.normalize) };
}

/** 본체의 버전 목록을 받아 가족 패키지를 묶는다. */
export async function listWithFamily(
	main: string,
	family: readonly string[],
	ecosystem: Ecosystem
): Promise<ReleaseList> {
	const [list, ...lists] = await Promise.all(
		[main, ...family].map((name) => ecosystem.listReleases(name))
	);
	return withFamily(
		main,
		list,
		family.map((name, index) => ({ name, releases: lists[index].releases })),
		ecosystem.scheme(main)
	);
}
