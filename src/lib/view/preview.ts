import type { PackageData } from '#lib/data/types.ts';
import { countModules } from './related.ts';
import { filterRows, toRows, type VersionRow } from './versions.ts';

/** 표의 자리에 한 번에 보이는 줄보다 넉넉하다. 더 넣어도 화면은 같고 HTML만 커진다. */
export const MAX_PREVIEW = 20;

/** 미리 만든 HTML에 넣는 버전 표의 앞부분. 데이터를 다 받으면 전체 표로 바뀐다. */
export type VersionPreview = {
	rows: VersionRow[];
	/** 이 줄들과 그 권장 버전의 선택 모듈 건수. */
	modules?: Map<string, number>;
};

export function previewVersions(data: PackageData): VersionPreview {
	const unfiltered = { q: '', major: '', pre: false, eol: false };
	const rows = filterRows(toRows(data), data, unfiltered).slice(0, MAX_PREVIEW);
	const shown = new Set(rows.flatMap(({ entry }) => [entry.version, entry.safe, entry.saferLine]));
	const modules = countModules(data);
	return {
		rows,
		...(modules && { modules: new Map([...modules].filter(([version]) => shown.has(version))) })
	};
}
