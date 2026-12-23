import type { StackCatalog } from './catalog.ts';
import { identify } from './catalog.ts';
import { libraryKey, libraryOf } from './libraries.ts';
import { LIMITS } from './limits.ts';
import type { Declared, Pin, StackSource } from './types.ts';

/** 점검할 스택 하나. 파일에서 읽었거나 손으로 넣었다. */
export type StackItem = {
	id: string;
	/** 손으로 넣은 것은 지울 수 있고, 파일에서 읽은 것은 버전을 모름으로 되돌릴 수 있다. */
	origin: 'file' | 'hand';
	source?: StackSource;
	/** 파일에 적힌 이름. SETO에 있으면 화면에는 제품 이름을 쓴다. */
	name: string;
	slug?: string;
	written: string;
	pin: Pin;
	/** 버전을 모르는 항목에 사용자가 고른 버전. */
	picked?: string;
	/** 스택 추가 모달에서 넣은 순서. */
	addedAt?: number;
	/**
	 * 이름과 버전을 묻지 않고 OSV에 보내도 된다. 공개 저장소에서 읽었거나, 사용자가 확인을 눌렀거나,
	 * 공유한 쪽이 이미 확인한 것이다. 올린 파일에는 회사 안의 이름이 있을 수 있어 붙이지 않는다.
	 */
	send?: true;
	files: string[];
};

/** 화면과 링크에 들어가는 글자의 길이. 파일에 무엇이 적혀 있어도 이보다 길게 두지 않는다. */
const MAX_NAME = 120;
const MAX_WRITTEN = 80;

const versionKey = ({ pin, written }: Pick<StackItem, 'pin' | 'written'>) =>
	pin.kind === 'version' ? pin.version : written;

/** 읽은 것을 제품에 잇고 같은 것을 한 줄로 묶는다. 한도를 넘은 수는 따로 알린다. */
export function toItems(
	declared: Declared[],
	catalog: StackCatalog
): { items: StackItem[]; dropped: number } {
	const byKey = new Map<string, StackItem>();
	/** 본체의 표에 건수가 있을 수 있는 관련 패키지. id마다 본체의 주소 이름이다. */
	const members = new Map<string, string>();
	for (const entry of declared) {
		const identity = identify(catalog, entry.source, entry.name);
		const pin: Pin =
			identity?.relation === 'derived' && entry.pin.kind !== 'open'
				? { kind: 'open', reason: 'derived' }
				: entry.pin;
		const slug = identity?.relation === 'member' ? undefined : identity?.slug;
		const base = {
			source: entry.source,
			name: entry.name.slice(0, MAX_NAME),
			...(slug ? { slug } : {}),
			written: entry.written.replace(/\s+/g, ' ').slice(0, MAX_WRITTEN),
			pin
		};
		// 같은 제품의 다른 패키지(react, react-dom)는 버전이 같으면 한 줄이다.
		const subject = slug ? `=${slug}` : `${entry.source}:${entry.name}`;
		const key = `${subject}\n${versionKey(base)}\n${pin.kind === 'open' ? pin.reason : ''}`;
		const found = byKey.get(key);
		if (found) {
			if (!found.files.includes(entry.file)) found.files.push(entry.file);
		} else {
			const id = `f${byKey.size}`;
			byKey.set(key, { id, origin: 'file', ...base, files: [entry.file] });
			if (identity && !slug) members.set(id, identity.slug);
		}
	}
	const all = [...byKey.values()];
	const present = new Set(
		all.filter((item) => item.slug).map((item) => `${item.slug}\n${versionKey(item)}`)
	);
	// 본체가 같은 버전으로 있으면 그 줄의 기본 구성이나 선택 모듈에 이미 들어 있다. 나머지는 등록되지 않은 스택이다.
	const kept = all.filter((item) => !present.has(`${members.get(item.id)}\n${versionKey(item)}`));
	// 한도를 넘으면 등록되지 않은 스택부터 뺀다.
	const ordered =
		kept.length > LIMITS.items ? kept.toSorted((a, b) => Number(!a.slug) - Number(!b.slug)) : kept;
	return {
		items: ordered.slice(0, LIMITS.items),
		dropped: Math.max(0, kept.length - LIMITS.items)
	};
}

/** 데이터를 받아야 하는 제품. */
export const slugsOf = (items: StackItem[]): string[] => [
	...new Set(items.flatMap(({ slug }) => slug ?? []))
];

/** 읽어 낸 스택에서 파일에 적혀 있던 것을 되살린다. 파일의 내용이 없어진 뒤에 다른 파일과 다시 묶을 때 쓴다. */
export const declaredOf = (items: StackItem[]): Declared[] =>
	items.flatMap(({ origin, source, name, written, pin, files }) =>
		origin === 'file' && source ? files.map((file) => ({ source, name, written, pin, file })) : []
	);

const subjectOf = ({ slug, source, name }: StackItem) => (slug ? `=${slug}` : `${source}:${name}`);

/**
 * 파일을 더해 다시 읽은 스택에 앞서 한 일을 옮긴다. 손으로 넣은 것과 고른 버전은 그대로 두고,
 * OSV에 보내도 된다고 한 것은 이름과 버전이 같은 것에만 옮긴다. 새 파일의 이름은 다시 물어야 한다.
 */
export function carryOver(before: StackItem[], read: StackItem[]): StackItem[] {
	const allowed = new Set(
		before.flatMap((item) => {
			const library = item.send && libraryOf(item);
			return library ? [libraryKey(library)] : [];
		})
	);
	const picks = new Map<string, StackItem>();
	for (const item of before.filter(({ origin, picked }) => origin === 'file' && picked)) {
		const same = read.filter((each) => subjectOf(each) === subjectOf(item));
		// 잠금 파일을 더해 적힌 버전이 달라졌어도 같은 파일에 적힌 것이면 같은 줄이다.
		const target =
			same.find(({ written }) => written === item.written) ??
			same.find(({ files }) => files.some((file) => item.files.includes(file)));
		if (target) picks.set(target.id, item);
	}
	const files = read.map((item): StackItem => {
		const library = libraryOf(item);
		const { picked, addedAt } = picks.get(item.id) ?? {};
		return {
			...item,
			...(picked === undefined ? {} : { picked }),
			...(addedAt === undefined ? {} : { addedAt }),
			...(library && allowed.has(libraryKey(library)) ? { send: true } : {})
		};
	});
	return [...files, ...before.filter(({ origin }) => origin === 'hand')];
}
