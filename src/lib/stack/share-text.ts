import { LIMITS } from './limits.ts';
import { OPEN_REASONS, type OpenReason, type StackSource } from './types.ts';

/**
 * 공유하는 스택을 적은 글. 긴 링크의 `#` 뒤와 짧은 링크로 저장하는 내용이 같다.
 * 화면과 Pages Functions가 같이 쓴다. 제품 목록이 있어야 하는 일은 share.ts가 한다.
 *
 * `v=1&s=next@15.1.2,postgresql@16.1&o=npm:lucide-react@0.525.0&u=redis@7.2~series&n=4`
 * - v: 형식의 판. 모양을 바꾸면 올리고, 옛 판은 계속 읽는다
 * - s: 제품과 버전. 받는 사람은 그때의 데이터로 다시 확인한다
 * - o: 등록되지 않아 OSV에서 확인을 마친 라이브러리. 받는 쪽도 열자마자 OSV에서 다시 확인한다.
 *   범위의 가장 낮은 버전으로 확인했으면 `npm:left-pad@^1.0.0`처럼 범위를 적는다
 * - u: 확인하지 못한 스택. `~` 뒤는 까닭, 등록되지 않은 것은 `unsupported`고 앞에 `npm:`처럼 출처를 붙인다.
 *   회사 안의 이름일 수 있어 받는 쪽에서 저절로 보내지 않는다.
 *   `next@^15.0.0~range`는 받는 쪽이 범위의 가장 낮은 버전을 다시 찾아 확인한다
 * - n: s, o, u의 개수. 맨 끝에 있어 메신저가 링크를 자르면 없어진다
 */
const VERSION = '1';

export const UNREGISTERED = 'unsupported';

export type ShareEntry =
	| { list: 's'; name: string; written: string }
	| { list: 'o'; source: StackSource; name: string; written: string }
	| {
			list: 'u';
			source?: StackSource;
			name: string;
			written: string;
			reason: OpenReason;
			detail?: string;
	  }
	| {
			list: 'u';
			source: StackSource;
			name: string;
			written: string;
			reason: typeof UNREGISTERED;
			detail?: string;
	  };

const LISTS = ['s', 'o', 'u'] as const;

/** 이름과 버전에 쓰이는 글자와 길이만 받는다. */
export const NAME = /^[A-Za-z0-9@._/:+-]{1,120}$/;
export const WRITTEN = /^[A-Za-z0-9._+:/*^~<>=!|,${}()[\]\s-]{1,80}$/;
export const DETAIL = /^[A-Za-z0-9._+/*-]{1,80}$/;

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

const isSource = (text: string): text is StackSource => SOURCES.has(text as StackSource);

/** 값 안의 구분자는 모두 퍼센트로 적는다. 링크를 끊지 않는 `/`와 `:`만 읽기 좋게 그대로 둔다. */
const encode = (text: string) =>
	encodeURIComponent(text)
		.replaceAll('%2F', '/')
		.replaceAll('%3A', ':')
		.replaceAll('~', '%7E')
		.replaceAll("'", '%27');

function decode(text: string): string | undefined {
	try {
		return decodeURIComponent(text);
	} catch {
		return undefined;
	}
}

function writeEntry(entry: ShareEntry): string {
	const source = entry.list === 's' ? undefined : entry.source;
	const text = `${encode(source ? `${source}:${entry.name}` : entry.name)}@${encode(entry.written)}`;
	if (entry.list !== 'u') return text;
	const detail = entry.detail === undefined ? '' : `.${encode(entry.detail)}`;
	return `${text}~${entry.reason}${detail}`;
}

export function writeShare(entries: ShareEntry[]): string {
	const lists = LISTS.flatMap((list) => {
		const texts = entries.filter((entry) => entry.list === list).map(writeEntry);
		return texts.length ? [`${list}=${texts.join(',')}`] : [];
	});
	return [`v=${VERSION}`, ...lists, `n=${entries.length}`].join('&');
}

/** `이름@버전`. 이름의 `@`는 퍼센트로 적혀 있어 마지막 `@`가 구분자다. */
function split(text: string): { subject: string; written: string } | undefined {
	const at = text.lastIndexOf('@');
	const subject = at < 1 ? undefined : decode(text.slice(0, at));
	const written = decode(text.slice(at + 1));
	if (!subject || !written || !NAME.test(subject) || !WRITTEN.test(written)) return undefined;
	return { subject, written };
}

/** `npm:이름`. 출처가 없거나 모르는 출처면 undefined다. */
function splitSource(subject: string): { source: StackSource; name: string } | undefined {
	const colon = subject.indexOf(':');
	const source = colon > 0 ? subject.slice(0, colon) : '';
	return isSource(source) ? { source, name: subject.slice(colon + 1) } : undefined;
}

function readUnknown(text: string): ShareEntry | undefined {
	const [body, why = ''] = text.split('~');
	const [reasonText, ...rest] = why.split('.');
	const detail = rest.length ? decode(rest.join('.')) : undefined;
	const found = split(body);
	if (!found || (detail !== undefined && !DETAIL.test(detail))) return undefined;
	const { subject, written } = found;
	const from = splitSource(subject);
	const more = detail === undefined ? {} : { detail };
	if (reasonText === UNREGISTERED) {
		return from && { list: 'u', ...from, written, reason: UNREGISTERED, ...more };
	}
	const reason = OPEN_REASONS.find((known) => known === reasonText);
	return reason && { list: 'u', ...(from ?? { name: subject }), written, reason, ...more };
}

function readEntry(list: (typeof LISTS)[number], text: string): ShareEntry | undefined {
	if (list === 'u') return readUnknown(text);
	const found = split(text);
	if (!found) return undefined;
	const { subject, written } = found;
	if (list === 's') return { list, name: subject, written };
	const from = splitSource(subject);
	return from && { list, ...from, written };
}

/** 글은 누구나 고칠 수 있다. 읽을 수 있는 항목만 돌려주고, 모르는 형식이면 undefined다. */
export function readShare(
	text: string
): { entries: ShareEntry[]; incomplete: boolean } | undefined {
	if (text.length > LIMITS.linkLength) return undefined;
	const values = new Map(
		text.split('&').map((part): [string, string] => {
			const at = part.indexOf('=');
			return at < 0 ? [part, ''] : [part.slice(0, at), part.slice(at + 1)];
		})
	);
	if (values.get('v') !== VERSION) return undefined;
	const count = Number(/^\d{1,4}$/.exec(values.get('n') ?? '')?.[0] ?? -1);
	const texts = LISTS.flatMap((list) =>
		(values.get(list) ?? '')
			.split(',')
			.filter(Boolean)
			.map((entry) => ({ list, entry }))
	);
	// 잘린 링크의 마지막 항목은 1.12.10이 1.12.1로 끊긴 것일 수 있어 버린다.
	const whole = count < 0 ? texts.slice(0, -1) : texts;
	const entries = whole
		.slice(0, LIMITS.items)
		.map(({ list, entry }) => readEntry(list, entry))
		.filter((entry) => entry !== undefined);
	return entries.length ? { entries, incomplete: entries.length !== count } : undefined;
}

/** 적힌 버전은 `<`와 띄어쓰기를 쓸 수 있어 태그처럼 보이는 것을 따로 거른다. */
const TAG = /<(?:[/!]|[A-Za-z][A-Za-z0-9]*[\s/>])/;

/**
 * 서버에 저장해도 되는 글인지. 누구나 보낼 수 있으므로, 읽어서 다시 적은 것과 한 글자라도 다르면 받지 않는다.
 * 읽을 때는 넘어가는 군더더기에 다른 글을 숨길 수 없게 한다.
 */
export function isStorable(text: string): boolean {
	const shared = readShare(text);
	return (
		shared !== undefined &&
		writeShare(shared.entries) === text &&
		!shared.entries.some(({ written }) => TAG.test(written))
	);
}

/** 짧은 링크의 번호. 헷갈리는 글자(0, O, I, l)는 쓰지 않는다. */
export const SHARE_ID_LETTERS = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export const SHARE_ID_LENGTH = 8;

export const isShareId = (text: unknown): text is string =>
	typeof text === 'string' &&
	text.length === SHARE_ID_LENGTH &&
	[...text].every((letter) => SHARE_ID_LETTERS.includes(letter));
