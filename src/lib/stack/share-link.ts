import { resolve } from '$app/paths';
import type { Locale } from '#lib/i18n/locales.ts';
import { SITE_ORIGIN } from '#lib/site.ts';
import { isShareId } from './share-text.ts';

/** 누른 뒤 5초가 지나면 복사를 막는 브라우저가 있어 그 안에 끝낸다. */
const SAVE_MS = 4000;
const LOAD_MS = 10_000;

const API = '/api/share';

async function save(stack: string): Promise<string | undefined> {
	try {
		const response = await fetch(API, {
			method: 'POST',
			body: stack,
			signal: AbortSignal.timeout(SAVE_MS)
		});
		if (!response.ok) return undefined;
		const { id } = await response.json();
		return isShareId(id) ? id : undefined;
	} catch {
		return undefined;
	}
}

/** 스택을 저장하고 짧은 링크를 만든다. 저장하지 못하면 스택을 통째로 적은 긴 링크다. */
export async function createShareLink(stack: string, lang: Locale): Promise<string> {
	const id = await save(stack);
	return id
		? `${location.origin}${resolve('/s/[id]', { id })}`
		: `${SITE_ORIGIN}/${lang}/check#${stack}`;
}

/** 짧은 링크로 저장한 스택. 없는 번호면 undefined고, 받지 못하면 실패한다. */
export async function loadShare(id: string): Promise<string | undefined> {
	if (!isShareId(id)) return undefined;
	const response = await fetch(`${API}/${id}`, { signal: AbortSignal.timeout(LOAD_MS) });
	if (response.status === 404) return undefined;
	if (!response.ok) throw new Error(`${response.status} ${API}`);
	const { stack } = await response.json();
	return stack;
}
