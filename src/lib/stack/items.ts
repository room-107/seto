import type { StackCatalog } from './catalog.ts';
import { identify } from './catalog.ts';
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
	/** 표가 따로 없는 관련 패키지다. 같은 버전의 본체가 있으면 그 줄이 선택 모듈로 보여준다. */
	member?: true;
	written: string;
	pin: Pin;
	/** 버전을 모르는 항목에 사용자가 고른 버전. */
	picked?: string;
	/** 스택 추가 모달에서 넣은 순서. */
	addedAt?: number;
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
	for (const entry of declared) {
		const identity = identify(catalog, entry.source, entry.name);
		const pin: Pin =
			identity && identity.relation !== 'same' && entry.pin.kind !== 'open'
				? { kind: 'open', reason: identity.relation === 'member' ? 'separate' : 'derived' }
				: entry.pin;
		const base = {
			source: entry.source,
			name: entry.name.slice(0, MAX_NAME),
			...(identity ? { slug: identity.slug } : {}),
			...(identity?.relation === 'member' ? { member: true as const } : {}),
			written: entry.written.replace(/\s+/g, ' ').slice(0, MAX_WRITTEN),
			pin
		};
		// 같은 제품의 다른 패키지(react, react-dom)는 버전이 같으면 한 줄이다.
		const subject =
			identity && !base.member ? `=${identity.slug}` : `${entry.source}:${entry.name}`;
		const key = `${subject}\n${versionKey(base)}\n${pin.kind === 'open' ? pin.reason : ''}`;
		const found = byKey.get(key);
		if (found) {
			if (!found.files.includes(entry.file)) found.files.push(entry.file);
		} else {
			byKey.set(key, { id: `f${byKey.size}`, origin: 'file', ...base, files: [entry.file] });
		}
	}
	const all = [...byKey.values()];
	const present = new Set(
		all
			.filter((item) => item.slug && !item.member)
			.map((item) => `${item.slug}\n${versionKey(item)}`)
	);
	// 본체가 같은 버전으로 있으면 그 줄의 기본 구성이나 선택 모듈에 이미 들어 있다.
	const kept = all.filter((item) => !item.member || !present.has(`${item.slug}\n${item.written}`));
	// 한도를 넘으면 SETO에 없는 스택부터 뺀다.
	const ordered =
		kept.length > LIMITS.items ? kept.toSorted((a, b) => Number(!a.slug) - Number(!b.slug)) : kept;
	return {
		items: ordered.slice(0, LIMITS.items),
		dropped: Math.max(0, kept.length - LIMITS.items)
	};
}

/** 데이터를 받아야 하는 제품. */
export const slugsOf = (items: StackItem[]): string[] => [
	...new Set(items.flatMap(({ slug, member }) => (slug && !member ? [slug] : [])))
];
