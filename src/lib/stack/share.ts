import { identify, type StackCatalog } from './catalog.ts';
import type { StackItem } from './items.ts';
import { libraryOf } from './libraries.ts';
import { explicitRange, parseRange, writtenFloor } from './ranges.ts';
import { isListed, type StackReport, type UnknownRow } from './report.ts';
import {
	DETAIL,
	NAME,
	readShare,
	UNREGISTERED,
	WRITTEN,
	writeShare,
	type ShareEntry
} from './share-text.ts';
import type { OpenReason, Pin, StackSource } from './types.ts';

/** 점검 결과와 공유하는 글 사이를 오간다. 저장소와 파일 이름은 넣지 않는다. */

/** 하나로 정해진 버전. `1.x`와 `latest`는 아니다. */
const EXACT = /^v?\d(?!.*\.[xX*](?:\.|$))[A-Za-z0-9._+-]{0,79}$/;

/**
 * 링크에 넣지 않는 것. 사내 레지스트리나 저장소에서 바로 받는 것은 회사 안의 이름일 수 있고,
 * 이름이 변수인 이미지는 받는 사람에게 알려 줄 것이 없다.
 */
const isWithheld = ({ product, reason, name }: UnknownRow) =>
	!product &&
	(reason === 'registry' || reason === 'direct' || reason === 'variable' || !NAME.test(name));

const readable = (written: string) => (WRITTEN.test(written) ? written : '-');

const detailOf = (detail: string | undefined) =>
	detail !== undefined && DETAIL.test(detail) ? { detail } : {};

export function encodeShare({ rows, unknown, unregistered }: StackReport): string {
	const known = rows
		.filter(isListed)
		.flatMap(({ product, entry, ranges }): ShareEntry[] => {
			const name = product.slug;
			// 범위를 적으면 받는 쪽이 가장 낮은 버전을 다시 찾아 같은 줄과 같은 표시를 보여준다.
			return ranges.length
				? ranges.map((written) => ({ list: 'u', name, written, reason: 'range' }))
				: [{ list: 's', name, written: entry.version }];
		});
	const checked = rows.flatMap((row): ShareEntry[] => {
		if (isListed(row) || !NAME.test(row.name) || !EXACT.test(row.version)) return [];
		const { name, version, ranges, library } = row;
		const { source } = library;
		const texts = ranges.map((range) => (EXACT.test(range) ? explicitRange(range, source) : range));
		return (texts.length ? texts : [version]).map((written) => ({
			list: 'o',
			source,
			name,
			written
		}));
	});
	const open = unknown
		.filter((row) => !isWithheld(row))
		.map(({ product, source, name, written, reason, detail }): ShareEntry => ({
			list: 'u',
			...(product ? { name: product.slug } : { source: source ?? 'npm', name }),
			written: reason === 'direct' ? '-' : readable(written),
			reason,
			...detailOf(detail)
		}));
	const others = unregistered
		.filter(({ name }) => NAME.test(name))
		.map(({ source = 'npm', name, written, library, reason }): ShareEntry => ({
			list: 'u',
			source,
			name,
			written: readable(written),
			// 까닭이 없으면 받는 쪽이 적힌 범위의 가장 낮은 버전으로 읽는다. 잠금 파일에 버전이 여러 개면 그것이 아니다.
			...(reason === 'ambiguous'
				? { reason }
				: { reason: UNREGISTERED, ...(library?.range ? {} : detailOf(library?.version)) })
		}));
	return writeShare([...known, ...checked, ...open, ...others]);
}

export type SharedStack = {
	items: StackItem[];
	/** 읽지 못한 항목이 있다. 링크가 잘렸거나 손댄 것이다. */
	incomplete: boolean;
};

type Unregistered = { source: StackSource; name: string; written: string; version?: string };

/** 받은 글이 그 생태계의 범위이고 가장 낮은 버전을 알 수 있는지. */
function isRange(source: StackSource, written: string): boolean {
	const range =
		source === 'docker' || source === 'runtime' ? undefined : parseRange(written, source);
	return range !== undefined && writtenFloor(range) !== undefined;
}

/** 링크를 만들 때는 등록되지 않았던 것. 그사이 등록됐으면 그 제품으로 읽는다. */
function toUnregistered(
	{ source, name, written, version }: Unregistered,
	id: string,
	catalog: StackCatalog
): StackItem {
	const identity = identify(catalog, source, name);
	const pin: Pin =
		version !== undefined
			? { kind: 'version', version }
			: source === 'docker' || source === 'runtime'
				? { kind: 'tag', tag: written }
				: { kind: 'open', reason: isRange(source, written) ? 'range' : 'series' };
	return {
		id,
		origin: 'file',
		source,
		name,
		...(identity?.relation === 'same' ? { slug: identity.slug } : {}),
		written,
		pin,
		files: []
	};
}

const RETRIED: ReadonlySet<OpenReason> = new Set<OpenReason>(['series', 'floating', 'unlisted']);

function toItem(entry: ShareEntry, id: string, catalog: StackCatalog): StackItem {
	const { name, written } = entry;
	if (entry.list === 's') {
		const pin: Pin = { kind: 'version', version: written };
		return { id, origin: 'file', name, slug: name, written, pin, files: [] };
	}
	if (entry.list === 'o') {
		// 라이브러리의 버전이나 범위일 때만 저절로 보낸다. 손댄 링크의 다른 것은 확인하지 못한 줄로 남긴다.
		const exact = EXACT.test(written) ? { version: written } : {};
		const item = toUnregistered({ source: entry.source, name, written, ...exact }, id, catalog);
		return libraryOf(item) ? { ...item, send: true } : item;
	}
	const { reason, detail } = entry;
	if (reason === UNREGISTERED) {
		return toUnregistered({ source: entry.source, name, written, version: detail }, id, catalog);
	}
	// 버전이 적혀 있던 것은 그사이 목록에 생겼을 수 있어 다시 찾아본다.
	const pin: Pin = RETRIED.has(reason)
		? { kind: 'tag', tag: written }
		: { kind: 'open', reason, ...(detail === undefined ? {} : { detail }) };
	const named = entry.source ? { source: entry.source, name } : { name, slug: name };
	return { id, origin: 'file', ...named, written, pin, files: [] };
}

/** 이 주소에 공유한 스택이 들어 있는지. */
export const isShare = (hash: string): boolean => /^#v=/.test(hash);

/** 링크의 내용은 누구나 고칠 수 있다. 모양과 개수를 확인하고, 읽을 수 없으면 undefined다. */
export function decodeShare(hash: string, catalog: StackCatalog): SharedStack | undefined {
	const shared = isShare(hash) ? readShare(hash.slice(1)) : undefined;
	return (
		shared && {
			items: shared.entries.map((entry, index) => toItem(entry, `s${index}`, catalog)),
			incomplete: shared.incomplete
		}
	);
}
