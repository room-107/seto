import type { StackCatalog } from './catalog.ts';
import { carryOver, declaredOf, toItems, type StackItem } from './items.ts';
import { allowSending } from './libraries.ts';
import { fillManaged, type LoadBom } from './managed.ts';
import type { StackSession } from './session.ts';
import { noSources, place, readSources, type Batch, type Sources } from './sources.ts';

export type InputSource = Batch &
	Pick<StackSession, 'origin' | 'name' | 'skipped' | 'truncated'> & { mixedNames?: boolean };

/** 읽었지만 점검할 것이 없는 까닭. */
export type NothingFound =
	/** same은 이미 넣은 파일이고, ambiguous는 어느 파일의 것인지 알 수 없는 잠금 파일이다. */
	| { kind: 'noFiles' | 'noStack' | 'lockOnly' | 'same' | 'ambiguous' }
	| { kind: 'broken'; files: string[] }
	| { kind: 'skipped'; count: number };

/** 파일의 내용은 sources에만 있다. session은 브라우저 탭에 저장하므로 내용이 들어가지 않는다. */
export type Inspected = { session: StackSession; sources: Sources };

/** 파일을 읽어 점검할 스택을 만든다. */
export async function inspect(
	source: InputSource,
	catalog: StackCatalog,
	loadBom: LoadBom
): Promise<Inspected | NothingFound> {
	const { sources, skipped } = place(noSources, {
		...source,
		...(source.origin === 'repository' ? { folder: source.name ?? '' } : {})
	});
	const { declared, read, broken, unreadable, lockOnly } = readSources(sources);
	const { items, dropped } = toItems(await fillManaged(declared, loadBom), catalog);
	if (!items.length) {
		if (lockOnly) return { kind: 'lockOnly' };
		if (broken.length) return { kind: 'broken', files: broken };
		return { kind: read.length ? 'noStack' : 'noFiles' };
	}
	return {
		session: {
			origin: source.origin,
			...(source.name ? { name: source.name } : {}),
			// 공개 저장소에 적힌 이름은 이미 공개된 것이다.
			items: source.origin === 'repository' ? allowSending(items) : items,
			read,
			unreadable,
			mixedNames: source.mixedNames ?? false,
			skipped: source.skipped + skipped,
			skippedAdded: 0,
			truncated: source.truncated,
			dropped
		},
		sources
	};
}

/** 파일의 내용을 잃은 점검. 새로 고치거나 언어를 바꾸면 읽어 낸 스택만 남는다. */
export const sourcesOf = ({ items, read }: StackSession): Sources => ({
	projects: [],
	kept: declaredOf(items),
	keptFiles: read
});

const written = (items: StackItem[]) =>
	JSON.stringify(
		items
			.filter(({ origin }) => origin === 'file')
			.map(({ source, name, written, pin, files }) => [source, name, written, pin, files])
	);

/** 이미 나온 결과에 파일을 더한다. 더할 것이 없으면 까닭만 돌려주고 결과는 그대로다. */
export async function extend(
	{ session, sources }: Inspected,
	source: InputSource,
	catalog: StackCatalog,
	loadBom: LoadBom
): Promise<(Inspected & { added: number }) | NothingFound> {
	const placed = place(sources, source);
	const skipped = source.skipped + placed.skipped;
	if (!placed.added.length) {
		if (placed.ambiguous) return { kind: 'ambiguous' };
		if (skipped) return { kind: 'skipped', count: skipped };
		return { kind: source.files.length ? 'same' : 'noFiles' };
	}
	const result = readSources(placed.sources);
	const isNew = (label: string) => placed.added.includes(label);
	const added = result.read.filter(isNew);
	if (!added.length) {
		const broken = result.broken.filter(isNew);
		return broken.length ? { kind: 'broken', files: broken } : { kind: 'noFiles' };
	}
	const { items, dropped } = toItems(await fillManaged(result.declared, loadBom), catalog);
	if (written(items) === written(session.items)) {
		return { kind: placed.lockOnly ? 'lockOnly' : 'noStack' };
	}
	return {
		session: {
			...session,
			items: carryOver(session.items, items),
			read: result.read,
			unreadable: result.unreadable,
			mixedNames: session.mixedNames || Boolean(source.mixedNames) || placed.ambiguous,
			skippedAdded: session.skippedAdded + skipped,
			truncated: session.truncated || source.truncated,
			dropped
		},
		sources: placed.sources,
		added: added.length
	};
}
