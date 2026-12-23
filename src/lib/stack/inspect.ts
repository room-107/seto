import type { StackCatalog } from './catalog.ts';
import { toItems } from './items.ts';
import { allowSending } from './libraries.ts';
import { readProject } from './project.ts';
import type { StackSession } from './session.ts';
import type { InputFile } from './types.ts';

export type InputSource = Pick<StackSession, 'origin' | 'name' | 'skipped' | 'truncated'> & {
	files: InputFile[];
	/** 앞뒤 사정을 알려고 함께 읽은 파일. 여기에 적힌 스택은 세지 않는다. */
	context?: string[];
	mixedNames?: boolean;
};

/** 읽었지만 점검할 것이 없는 까닭. */
export type NothingFound =
	{ kind: 'noFiles' | 'noStack' | 'lockOnly' } | { kind: 'broken'; files: string[] };

/** 파일을 읽어 점검할 스택을 만든다. 파일의 내용은 돌려주는 값에 들어가지 않는다. */
export function inspect(source: InputSource, catalog: StackCatalog): StackSession | NothingFound {
	const { declared, read, broken, lockOnly } = readProject(source.files);
	const context = new Set(source.context);
	const { items, dropped } = toItems(
		declared.filter(({ file }) => !context.has(file)),
		catalog
	);
	if (!items.length) {
		if (lockOnly) return { kind: 'lockOnly' };
		if (broken.length) return { kind: 'broken', files: broken };
		return { kind: read.length ? 'noStack' : 'noFiles' };
	}
	const known = new Set(read);
	return {
		origin: source.origin,
		...(source.name ? { name: source.name } : {}),
		// 공개 저장소에 적힌 이름은 이미 공개된 것이다.
		items: source.origin === 'repository' ? allowSending(items) : items,
		read,
		unreadable: source.files.map(({ path }) => path).filter((path) => !known.has(path)),
		mixedNames: source.mixedNames ?? false,
		skipped: source.skipped,
		truncated: source.truncated,
		dropped
	};
}
