import { LIMITS } from './limits.ts';
import { isShareId, isStorable, SHARE_ID_LENGTH, SHARE_ID_LETTERS } from './share-text.ts';

/**
 * 짧은 공유 링크의 서버 쪽. Pages Functions(functions/api/share)가 부른다.
 * 스택을 적은 글과 만든 날짜만 저장하고, 누가 보냈는지는 저장하지도 기록하지도 않는다.
 */

/** 여기서 쓰는 만큼의 Cloudflare D1. */
export type Database = {
	prepare(sql: string): Statement;
	batch(statements: Statement[]): Promise<{ results: unknown[] }[]>;
};

type Statement = {
	bind(...values: string[]): Statement;
	first(): Promise<unknown>;
};

const NOT_STORED = 'no-store';
/** 번호는 내용에서 나오므로 같은 번호의 내용은 바뀌지 않는다. */
const FOREVER = 'public, max-age=31536000, immutable';

const answer = (status: number, body: object, headers: Record<string, string> = {}) =>
	Response.json(body, {
		status,
		headers: {
			'Cache-Control': NOT_STORED,
			'X-Content-Type-Options': 'nosniff',
			'X-Robots-Tag': 'noindex',
			...headers
		}
	});

export const refuseMethod = (allowed: string) =>
	answer(405, { error: 'method' }, { Allow: allowed });

/** 본문을 읽다가 한도를 넘으면 그만둔다. 적힌 길이는 믿지 않는다. */
async function readBody(request: Request, limit: number): Promise<string | undefined> {
	if (!request.body) return '';
	const reader = request.body.getReader();
	const decoder = new TextDecoder();
	let text = '';
	let size = 0;
	for (let part = await reader.read(); !part.done; part = await reader.read()) {
		size += part.value.byteLength;
		if (size > limit) {
			await reader.cancel();
			return undefined;
		}
		text += decoder.decode(part.value, { stream: true });
	}
	return text + decoder.decode();
}

/**
 * 내용의 해시에서 뽑은 번호들. 같은 내용이면 늘 같은 순서다.
 * 첫 번호를 다른 내용이 이미 쓰고 있으면 다음 번호를 쓴다.
 */
export async function shareIds(stack: string): Promise<string[]> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(stack));
	const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0'));
	const base = BigInt(SHARE_ID_LETTERS.length);
	let rest = BigInt(`0x${hex.join('')}`);
	const id = () =>
		Array.from({ length: SHARE_ID_LENGTH }, () => {
			const letter = SHARE_ID_LETTERS[Number(rest % base)];
			rest /= base;
			return letter;
		}).join('');
	return Array.from({ length: 5 }, id);
}

const stackIn = (row: unknown): string | undefined =>
	(row as { stack: string } | null | undefined)?.stack;

async function save(database: Database, stack: string): Promise<string> {
	for (const id of await shareIds(stack)) {
		const [, { results }] = await database.batch([
			database
				.prepare('INSERT INTO shares (id, stack) VALUES (?1, ?2) ON CONFLICT (id) DO NOTHING')
				.bind(id, stack),
			database.prepare('SELECT stack FROM shares WHERE id = ?1').bind(id)
		]);
		if (stackIn(results[0]) === stack) return id;
	}
	throw new Error('빈 번호가 없다');
}

/** `POST /api/share`. 본문은 스택을 적은 글이고, 답은 `{ id }`다. */
export async function postShare(request: Request, database: Database): Promise<Response> {
	// 다른 사이트의 화면이 여기를 저장소로 쓰지 못하게 한다. 브라우저는 POST에 늘 Origin을 붙인다.
	if (request.headers.get('origin') !== new URL(request.url).origin) {
		return answer(403, { error: 'origin' });
	}
	const stack = await readBody(request, LIMITS.linkLength);
	if (stack === undefined) return answer(413, { error: 'size' });
	if (!isStorable(stack)) return answer(400, { error: 'format' });
	try {
		return answer(200, { id: await save(database, stack) });
	} catch {
		return answer(503, { error: 'storage' });
	}
}

/** `GET /api/share/{번호}`. 답은 `{ stack }`이다. */
export async function getShare(id: string, database: Database): Promise<Response> {
	if (!isShareId(id)) return answer(404, { error: 'missing' });
	try {
		const row = await database.prepare('SELECT stack FROM shares WHERE id = ?1').bind(id).first();
		const stack = stackIn(row);
		return stack === undefined
			? answer(404, { error: 'missing' })
			: answer(200, { stack }, { 'Cache-Control': FOREVER });
	} catch {
		return answer(503, { error: 'storage' });
	}
}
