import type { Vulnerability } from '#lib/data/types.ts';

export type BundledSource = { name: string; vulnerabilities: Vulnerability[] };

export type MergedVulnerabilities = {
	/** 본체와 같이 설치되는 패키지의 취약점을 합쳐 최신순으로 늘어놓은 목록. */
	all: Vulnerability[];
	/** 본체 목록의 위치를 합친 목록의 위치로 바꾼다. */
	own: number[];
	/** 같이 설치되는 패키지 이름마다, 그 패키지 목록의 위치를 합친 목록의 위치로 바꾼다. */
	bundled: Map<string, number[]>;
};

const idsOf = (vulnerability: Vulnerability) => [
	vulnerability.id,
	vulnerability.sourceId,
	...vulnerability.aliases
];

const newestFirst = (a: Vulnerability, b: Vulnerability) =>
	b.published.localeCompare(a.published) || a.id.localeCompare(b.id);

/**
 * 같은 취약점이 본체와 같이 설치되는 패키지에 함께 등록돼 있으면 하나로 센다.
 * 본체에 있으면 본체 기록을, 없으면 처음 나온 패키지의 기록에 그 패키지 이름을 붙여 쓴다.
 */
export function mergeBundled(own: Vulnerability[], sources: BundledSource[]): MergedVulnerabilities {
	const all = [...own];
	const known = new Map<string, Vulnerability>();
	const remember = (vulnerability: Vulnerability) => {
		for (const id of idsOf(vulnerability)) if (!known.has(id)) known.set(id, vulnerability);
	};
	own.forEach(remember);
	const picked = sources.map((source) =>
		source.vulnerabilities.map((vulnerability) => {
			const found = idsOf(vulnerability)
				.map((id) => known.get(id))
				.find((match) => match !== undefined);
			if (found) return found;
			const added = { ...vulnerability, package: source.name };
			all.push(added);
			remember(added);
			return added;
		})
	);
	all.sort(newestFirst);
	const position = new Map(all.map((vulnerability, index) => [vulnerability, index]));
	const at = (vulnerability: Vulnerability) => position.get(vulnerability) ?? -1;
	return {
		all,
		own: own.map(at),
		bundled: new Map(sources.map((source, index) => [source.name, picked[index].map(at)]))
	};
}
