import type { StackItem } from './items.ts';
import type { UnknownRow } from './report.ts';

/** 점검 한 번. 파일의 내용은 두지 않고 읽어 낸 스택만 든다. */
export type StackSession = {
	origin: 'repository' | 'files' | 'hand';
	/** 저장소의 `주인/이름`. */
	name?: string;
	items: StackItem[];
	/** 내용을 읽은 파일. */
	read: string[];
	/** 형식이 깨졌거나 무엇인지 알 수 없는 파일. */
	unreadable: string[];
	/** 이름이 같은 파일이 섞여 있어 쓰지 않은 잠금 파일이 있다. */
	mixedNames: boolean;
	/** 한도를 넘었거나 받지 못해 읽지 않은 파일 수. */
	skipped: number;
	/** 저장소가 커서 파일 목록을 다 받지 못했다. */
	truncated: boolean;
	/** 한도를 넘어 결과에서 뺀 스택 수. */
	dropped: number;
	/** 등록되지 않은 라이브러리의 이름과 버전을 OSV에 보내도 된다고 했다. */
	asked?: true;
};

/**
 * 등록되지 않은 라이브러리를 묻지 않고 OSV에 보내도 되는지. 공개 저장소의 것은 이미 공개된 이름이고,
 * 올린 파일에는 회사 안의 이름이 있을 수 있어 사용자가 누른 뒤에만 보낸다.
 */
export const maySend = ({ origin, asked }: StackSession): boolean =>
	origin === 'repository' || asked === true;

export const emptySession = (): StackSession => ({
	origin: 'hand',
	items: [],
	read: [],
	unreadable: [],
	mixedNames: false,
	skipped: 0,
	truncated: false,
	dropped: 0
});

const nextOrder = (items: StackItem[]) =>
	Math.max(0, ...items.map(({ addedAt }) => addedAt ?? 0)) + 1;

/** 고른 버전을 넣는다. 빈 글자면 버전을 모르던 처음으로 돌린다. */
export function pickVersion(items: StackItem[], ids: string[], version: string): StackItem[] {
	return items.map((item) => {
		if (!ids.includes(item.id)) return item;
		if (item.origin === 'hand') {
			return { ...item, written: version, pin: { kind: 'version', version } };
		}
		const { picked: _picked, addedAt, ...rest } = item;
		return version
			? { ...rest, picked: version, ...(addedAt === undefined ? {} : { addedAt }) }
			: rest;
	});
}

/** 손으로 넣은 것은 지우고, 파일에서 읽은 것은 버전을 모르던 처음으로 돌린다. */
export function removeItems(items: StackItem[], ids: string[]): StackItem[] {
	return pickVersion(
		items.filter((item) => item.origin === 'file' || !ids.includes(item.id)),
		ids,
		''
	);
}

/** 확인하지 못한 줄 가운데 이 버전으로 채울 줄. */
export const rowToFill = (unknown: UnknownRow[], slug: string, version: string) =>
	unknown.find((row) => row.product?.slug === slug && row.candidates?.includes(version));

/**
 * 스택 추가 모달에서 고른 것을 넣는다. 확인하지 못한 줄에 맞으면 새로 넣지 않고 그 줄을 채운다.
 * 돌려주는 id는 방금 넣은 것이다.
 */
export function addByHand(
	items: StackItem[],
	{ slug, name, version }: { slug: string; name: string; version: string },
	fill?: UnknownRow
): { items: StackItem[]; id: string } {
	const addedAt = nextOrder(items);
	if (fill) {
		const filled = pickVersion(items, fill.ids, version).map((item) =>
			fill.ids.includes(item.id) ? { ...item, addedAt } : item
		);
		return { items: filled, id: fill.ids[0] };
	}
	const id = `h${addedAt}`;
	const item: StackItem = {
		id,
		origin: 'hand',
		name,
		slug,
		written: version,
		pin: { kind: 'version', version },
		addedAt,
		files: []
	};
	return { items: [...items, item], id };
}

/** 저장한 값의 모양이 바뀌면 이름을 바꾼다. 예전 값은 읽지 않는다. */
const KEY = 'seto-stack-1';

/** 새로 고침, 뒤로 가기, 언어 바꾸기 뒤에도 결과가 남게 이 탭에만 둔다. 저장하지 못해도 점검은 된다. */
export function saveSession(session: StackSession): void {
	try {
		sessionStorage.setItem(KEY, JSON.stringify(session));
	} catch {
		// 저장소를 못 쓰는 설정이거나 자리가 모자란다.
	}
}

export function restoreSession(): StackSession | undefined {
	try {
		const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as StackSession | null;
		return saved && Array.isArray(saved.items) ? { ...emptySession(), ...saved } : undefined;
	} catch {
		return undefined;
	}
}
