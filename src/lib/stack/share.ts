import { identify, type StackCatalog } from './catalog.ts';
import type { StackItem } from './items.ts';
import { libraryOf } from './libraries.ts';
import { LIMITS } from './limits.ts';
import { isListed, type StackReport, type UnknownRow } from './report.ts';
import { OPEN_REASONS, type OpenReason, type Pin, type StackSource } from './types.ts';

/**
 * 공유 링크의 `#` 뒤. 서버로 보내지지 않는 자리다. 저장소와 파일 이름은 넣지 않는다.
 *
 * `v=1&s=next@15.1.2,postgresql@16.1&o=npm:lucide-react@0.525.0&u=redis@7.2~series&n=4`
 * - v: 형식의 판. 모양을 바꾸면 올리고, 옛 판은 계속 읽는다
 * - s: 제품과 버전. 받는 사람은 그때의 데이터로 다시 확인한다
 * - o: 등록되지 않아 OSV에서 확인을 마친 라이브러리. 받는 쪽도 열자마자 OSV에서 다시 확인한다
 * - u: 확인하지 못한 스택. `~` 뒤는 까닭, 등록되지 않은 것은 `unsupported`고 앞에 `npm:`처럼 출처를 붙인다.
 *   회사 안의 이름일 수 있어 받는 쪽에서 저절로 보내지 않는다
 * - n: s, o, u의 개수. 맨 끝에 있어 메신저가 링크를 자르면 없어진다
 */
const VERSION = '1';

/** 값 안의 구분자는 모두 퍼센트로 적는다. 링크를 끊지 않는 `/`와 `:`만 읽기 좋게 그대로 둔다. */
const encode = (text: string) =>
	encodeURIComponent(text)
		.replaceAll('%2F', '/')
		.replaceAll('%3A', ':')
		.replaceAll('~', '%7E')
		.replaceAll("'", '%27');

const isSource = (text: string): text is StackSource => SOURCES.has(text as StackSource);

const SOURCES: ReadonlySet<StackSource> = new Set<StackSource>([
	'npm',
	'maven',
	'pypi',
	'packagist',
	'rubygems',
	'go',
	'crates',
	'nuget',
	'docker',
	'runtime'
]);

/** 이름과 버전에 쓰이는 글자와 길이만 받는다. */
const NAME = /^[A-Za-z0-9@._/:+-]{1,120}$/;
const WRITTEN = /^[A-Za-z0-9._+:/*^~<>=!|,${}()[\]\s-]{1,80}$/;
const DETAIL = /^[A-Za-z0-9._+/*-]{1,80}$/;
/** 하나로 정해진 버전. `1.x`와 `latest`는 아니다. */
const EXACT = /^v?\d(?!.*\.[xX*](?:\.|$))[A-Za-z0-9._+-]{0,79}$/;

/**
 * 링크에 넣지 않는 것. 사내 레지스트리나 저장소에서 바로 받는 것은 회사 안의 이름일 수 있고,
 * 이름이 변수인 이미지는 받는 사람에게 알려 줄 것이 없다.
 */
const isWithheld = ({ product, reason, name }: UnknownRow) =>
	!product &&
	(reason === 'registry' || reason === 'direct' || reason === 'variable' || !NAME.test(name));

const UNREGISTERED = 'unsupported';

const readable = (written: string) => encode(WRITTEN.test(written) ? written : '-');

export function encodeShare({ rows, unknown, unregistered }: StackReport): string {
	const known = rows
		.filter(isListed)
		.map(({ product, entry }) => `${encode(product.slug)}@${encode(entry.version)}`);
	const open = unknown
		.filter((row) => !isWithheld(row))
		.map(({ product, source, name, written, reason, detail }) => {
			const subject = product ? product.slug : `${source ?? 'npm'}:${name}`;
			const why =
				detail !== undefined && DETAIL.test(detail) ? `${reason}.${encode(detail)}` : reason;
			return `${encode(subject)}@${reason === 'direct' ? '-' : readable(written)}~${why}`;
		});
	const checked = rows.flatMap((row) =>
		!isListed(row) && NAME.test(row.name) && EXACT.test(row.version)
			? `${encode(`${row.library.source}:${row.name}`)}@${encode(row.version)}`
			: []
	);
	const others = unregistered
		.filter(({ name }) => NAME.test(name))
		.map(({ source = 'npm', name, written, library }) => {
			const version = library?.version;
			const exact = version && DETAIL.test(version) ? `.${encode(version)}` : '';
			return `${encode(`${source}:${name}`)}@${readable(written)}~${UNREGISTERED}${exact}`;
		});
	const unchecked = [...open, ...others];
	return [
		`v=${VERSION}`,
		...(known.length ? [`s=${known.join(',')}`] : []),
		...(checked.length ? [`o=${checked.join(',')}`] : []),
		...(unchecked.length ? [`u=${unchecked.join(',')}`] : []),
		`n=${known.length + checked.length + unchecked.length}`
	].join('&');
}

export type SharedStack = {
	items: StackItem[];
	/** 읽지 못한 항목이 있다. 링크가 잘렸거나 손댄 것이다. */
	incomplete: boolean;
};

function decode(text: string): string | undefined {
	try {
		return decodeURIComponent(text);
	} catch {
		return undefined;
	}
}

/** `이름@버전`. 이름의 `@`는 퍼센트로 적혀 있어 마지막 `@`가 구분자다. */
function split(text: string): [name: string | undefined, version: string | undefined] {
	const at = text.lastIndexOf('@');
	return at < 1 ? [undefined, undefined] : [decode(text.slice(0, at)), decode(text.slice(at + 1))];
}

function readRow(text: string, id: string): StackItem | undefined {
	const [slug, version] = split(text);
	if (!slug || !version || !NAME.test(slug) || !WRITTEN.test(version)) return undefined;
	return {
		id,
		origin: 'file',
		name: slug,
		slug,
		written: version,
		pin: { kind: 'version', version },
		files: []
	};
}

/** `npm:이름`. 출처가 없거나 모르는 출처면 undefined다. */
function splitSource(subject: string): { source: StackSource; name: string } | undefined {
	const colon = subject.indexOf(':');
	const source = colon > 0 ? subject.slice(0, colon) : '';
	return isSource(source) ? { source, name: subject.slice(colon + 1) } : undefined;
}

type Unregistered = { source: StackSource; name: string; written: string; version?: string };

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
				: { kind: 'open', reason: 'series' };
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

/** 라이브러리의 정확한 버전일 때만 저절로 보낸다. 손댄 링크의 다른 것은 확인하지 못한 줄로 남긴다. */
function readChecked(text: string, id: string, catalog: StackCatalog): StackItem | undefined {
	const [subject, version] = split(text);
	if (!subject || !version || !NAME.test(subject) || !WRITTEN.test(version)) return undefined;
	const from = splitSource(subject);
	if (!from) return undefined;
	const exact = EXACT.test(version) ? { version } : {};
	const item = toUnregistered({ ...from, written: version, ...exact }, id, catalog);
	return libraryOf(item) ? { ...item, send: true } : item;
}

const RETRIED: ReadonlySet<OpenReason> = new Set<OpenReason>(['series', 'floating', 'unlisted']);

function readUnknown(text: string, id: string, catalog: StackCatalog): StackItem | undefined {
	const [body, why = ''] = text.split('~');
	const [reasonText, ...rest] = why.split('.');
	const detail = rest.length ? decode(rest.join('.')) : undefined;
	const [subject, written] = split(body);
	if (!subject || !written || !NAME.test(subject) || !WRITTEN.test(written)) return undefined;
	if (detail !== undefined && !DETAIL.test(detail)) return undefined;
	const from = splitSource(subject);
	if (reasonText === UNREGISTERED) {
		return from && toUnregistered({ ...from, written, version: detail }, id, catalog);
	}
	const reason = OPEN_REASONS.find((known) => known === reasonText);
	if (!reason) return undefined;
	// 버전이 적혀 있던 것은 그사이 목록에 생겼을 수 있어 다시 찾아본다.
	const pin: Pin = RETRIED.has(reason)
		? { kind: 'tag', tag: written }
		: { kind: 'open', reason, ...(detail === undefined ? {} : { detail }) };
	const named = from ?? { name: subject, slug: subject };
	return { id, origin: 'file', ...named, written, pin, files: [] };
}

const READERS = { s: readRow, o: readChecked, u: readUnknown };

/** 이 주소에 공유한 스택이 들어 있는지. */
export const isShare = (hash: string): boolean => /^#v=/.test(hash);

/** 링크의 내용은 누구나 고칠 수 있다. 모양과 개수를 확인하고, 읽을 수 없으면 undefined다. */
export function decodeShare(hash: string, catalog: StackCatalog): SharedStack | undefined {
	if (!isShare(hash) || hash.length > LIMITS.linkLength) return undefined;
	const values = new Map(
		hash
			.slice(1)
			.split('&')
			.map((part): [string, string] => {
				const at = part.indexOf('=');
				return at < 0 ? [part, ''] : [part.slice(0, at), part.slice(at + 1)];
			})
	);
	if (values.get('v') !== VERSION) return undefined;
	const count = Number(/^\d{1,4}$/.exec(values.get('n') ?? '')?.[0] ?? -1);
	const texts = (['s', 'o', 'u'] as const).flatMap((list) =>
		(values.get(list) ?? '')
			.split(',')
			.filter(Boolean)
			.map((text) => ({ list, text }))
	);
	// 잘린 링크의 마지막 항목은 1.12.10이 1.12.1로 끊긴 것일 수 있어 버린다.
	const whole = count < 0 ? texts.slice(0, -1) : texts;
	const items = whole
		.slice(0, LIMITS.items)
		.map(({ list, text }, index) => READERS[list](text, `s${index}`, catalog))
		.filter((item) => item !== undefined);
	return items.length ? { items, incomplete: items.length !== count } : undefined;
}
