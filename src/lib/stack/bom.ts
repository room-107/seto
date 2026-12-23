/** BOM이 정하는 의존성 버전. 수집할 때 계열(3.5)마다 파일 하나로 만들고, 화면은 필요한 계열만 받는다. */

export type ManagedVersion = {
	version: string;
	/** 이 버전이나 이 버전을 정한 BOM의 버전을 적은 속성. 프로젝트가 이 속성을 바꾸면 버전도 바뀐다. */
	property?: string;
	/**
	 * BOM이 가져온 다른 BOM이 정했다. 이때 속성의 값은 그 다른 BOM의 버전이다.
	 * same은 그 BOM과 같은 번호로 나온 것이라, 속성을 바꾸면 그 번호로 바뀐다. other는 무엇으로 바뀔지 모른다.
	 */
	imported?: 'same' | 'other';
};

/** `그룹:아티팩트`마다의 버전. */
export type BomContents = Map<string, ManagedVersion>;

/** 버전이 늘 같이 바뀌는 아티팩트들. */
export type BomEntry = Omit<ManagedVersion, 'version'> & {
	artifacts: string[];
	/** BomFile의 versions 순서대로 [버전, 이어지는 수]. 그 버전의 BOM에 없으면 빈 글자다. */
	runs: [version: string, count: number][];
};

/** static/data/boms/{제품}/{계열}.json */
export type BomFile = {
	/** 최신순. */
	versions: string[];
	groups: Record<string, BomEntry[]>;
	/** 버전을 풀지 못해 뺀 의존성의 수. 없는 버전은 0이다. */
	unresolved?: Record<string, number>;
};

/** 파일을 나누는 계열. 3.5.0은 3.5다. */
export const bomLine = (version: string): string => version.split('.').slice(0, 2).join('.');

/** 한 버전의 내용. 파일에 없는 버전이면 undefined다. */
export function readBom({ versions, groups }: BomFile, version: string): BomContents | undefined {
	const at = versions.indexOf(version);
	if (at < 0) return undefined;
	const contents: BomContents = new Map();
	for (const [group, entries] of Object.entries(groups)) {
		for (const { artifacts, runs, ...source } of entries) {
			let end = 0;
			const managed = runs.find(([, count]) => (end += count) > at)?.[0];
			if (!managed) continue;
			for (const artifact of artifacts) {
				contents.set(`${group}:${artifact}`, { version: managed, ...source });
			}
		}
	}
	return contents;
}
