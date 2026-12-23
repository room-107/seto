import type { Messages } from '#lib/i18n/index.ts';
import { REGISTRY_NAMES } from '#lib/registries.ts';
import { isListed, type StackRow } from '#lib/stack/report.ts';
import type { StackSource } from '#lib/stack/types.ts';

/** 모노레포에서는 같은 스택이 파일 수십 개에 적혀 있다. 몇 개만 적고 나머지는 수로 적는다. */
const SHOWN_FILES = 3;

export function filesText(files: string[], m: Messages, shown = SHOWN_FILES): string {
	const names = files.slice(0, shown).join(', ');
	return files.length > shown
		? `${names} ${m.check.result.moreFiles(files.length - shown)}`
		: names;
}

/** 걸린 것이 없는 줄에 적는 말. 없다고 할 수 없으면 그 까닭을 적는다. */
export function nothingText(row: StackRow, m: Messages): string {
	if (!isListed(row)) return m.common.noKnown;
	if (row.entry.eol) return m.package.eol.label;
	return row.affectedInRange ? m.check.affectedInRange : m.common.noKnown;
}

/** 한 줄의 결과를 짧은 말로. */
export function verdictOf(row: StackRow, m: Messages): string {
	if (row.vulnerabilities.length) return m.check.verdict.affected(row.vulnerabilities.length);
	if (isListed(row) && row.modules.length) return m.check.verdict.modules(row.modules.length);
	return nothingText(row, m);
}

/** 등록된 제품이 아닌 스택의 이름 아래에 적는, 그 이름이 있는 곳. */
export function sourceText(source: StackSource | undefined, m: Messages): string {
	if (!source) return '';
	if (source === 'docker' || source === 'runtime') return m.check.unknown.sources[source];
	return REGISTRY_NAMES[source] ?? source;
}
