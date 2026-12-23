import { isSupporting, kindOf, type FileKind } from './kinds.ts';
import { LIMITS } from './limits.ts';
import type { InputFile } from './types.ts';

/**
 * 공개 GitHub 저장소를 브라우저에서 바로 읽는다. 로그인도 우리 서버도 거치지 않는다.
 * 파일 목록은 API에 한 번 묻고(시간당 60번까지), 내용은 한도가 따로인 raw 주소에서 받는다.
 */

export type RepositoryAddress = {
	owner: string;
	repository: string;
	/** /tree/나 /blob/ 뒤의 칸들. 가지 이름에도 `/`가 들어갈 수 있어 어디까지가 가지인지는 물어봐야 안다. */
	rest: string[];
};

const OWNER = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/;
const REPOSITORY = /^[\w.-]{1,100}$/;

function decodeSegment(segment: string): string | undefined {
	try {
		const decoded = decodeURIComponent(segment);
		return decoded === '.' || decoded === '..' || /[\\/\0]/.test(decoded) ? undefined : decoded;
	} catch {
		return undefined;
	}
}

/** github.com의 저장소 주소만 받는다. 다른 곳의 주소나 저장소가 아닌 주소는 undefined다. */
export function parseRepositoryAddress(input: string): RepositoryAddress | undefined {
	const text = input.trim();
	let url: URL;
	try {
		url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
	} catch {
		return undefined;
	}
	if (!/^(?:www\.)?github\.com$/i.test(url.host) || url.username || url.password) return undefined;
	const [owner, name = '', view, ...rest] = url.pathname
		.split('/')
		.filter(Boolean)
		.map(decodeSegment);
	const repository = name.replace(/\.git$/i, '');
	if (!owner || !OWNER.test(owner) || !REPOSITORY.test(repository) || /^\.+$/.test(repository)) {
		return undefined;
	}
	const inside = view === 'tree' || view === 'blob' ? rest : [];
	const segments = inside.filter((segment) => segment !== undefined);
	return segments.length === inside.length ? { owner, repository, rest: segments } : undefined;
}

export type RepositoryFailure = 'missing' | 'limit' | 'network' | 'empty';

export class RepositoryError extends Error {
	readonly kind: RepositoryFailure;
	/** 요청 한도가 풀리는 때. GitHub가 알려 줄 때만 있다. */
	readonly resetAt?: Date;

	constructor(kind: RepositoryFailure, resetAt?: Date) {
		super(kind);
		this.kind = kind;
		this.resetAt = resetAt;
	}
}

export type RepositoryFiles = {
	/** 화면 제목에 적는 `주인/저장소`. */
	name: string;
	files: InputFile[];
	/** 앞뒤 사정을 알려고 함께 읽은 위 폴더의 파일. 여기에 적힌 스택은 세지 않는다. */
	context: string[];
	/** 한도를 넘었거나 받지 못해 읽지 않은 파일 수. */
	skipped: number;
	/** 저장소가 너무 커서 GitHub가 목록을 잘랐다. */
	truncated: boolean;
};

type TreeEntry = { path: string; size: number };

const TIMEOUT_MS = 20_000;
const CONCURRENCY = 6;
/** 가지 이름에 `/`가 들어 있을 때 몇 칸까지 이어 볼지. */
const MAX_REF_SEGMENTS = 3;

const encodePath = (segments: string[]) => segments.map(encodeURIComponent).join('/');

async function request(fetcher: typeof fetch, url: string): Promise<Response> {
	try {
		return await fetcher(url, {
			credentials: 'omit',
			referrerPolicy: 'no-referrer',
			signal: AbortSignal.timeout(TIMEOUT_MS)
		});
	} catch {
		throw new RepositoryError('network');
	}
}

function limitOf(response: Response): RepositoryError | undefined {
	const spent = response.headers.get('x-ratelimit-remaining') === '0';
	const retry = Number(response.headers.get('retry-after'));
	if (response.status !== 429 && !(response.status === 403 && (spent || retry))) return undefined;
	const reset = Number(response.headers.get('x-ratelimit-reset')) * 1000;
	const at = reset || (retry ? Date.now() + retry * 1000 : 0);
	return new RepositoryError('limit', at ? new Date(at) : undefined);
}

type Tree = { entries: TreeEntry[]; truncated: boolean };

/** 없는 저장소, 비공개 저장소, 없는 가지는 모두 404라 구별할 수 없다. */
async function fetchTree(
	fetcher: typeof fetch,
	{ owner, repository }: RepositoryAddress,
	treeish: string,
	recursive: boolean
): Promise<Tree | undefined> {
	const url = `https://api.github.com/repos/${owner}/${repository}/git/trees/${encodeURIComponent(treeish)}`;
	const response = await request(fetcher, recursive ? `${url}?recursive=1` : url);
	const limit = limitOf(response);
	if (limit) throw limit;
	if (response.status === 404 || response.status === 422) return undefined;
	if (response.status === 409) throw new RepositoryError('empty');
	if (!response.ok) throw new RepositoryError(response.status < 500 ? 'missing' : 'network');
	const body = (await response.json().catch(() => {
		throw new RepositoryError('network');
	})) as { tree?: unknown; truncated?: unknown };
	const entries = (Array.isArray(body.tree) ? body.tree : []).flatMap((entry): TreeEntry[] =>
		// 120000은 다른 파일을 가리키는 심볼릭 링크다.
		entry?.type === 'blob' && entry.mode !== '120000' && typeof entry.path === 'string'
			? [{ path: entry.path, size: Number(entry.size) || 0 }]
			: []
	);
	return { entries, truncated: body.truncated === true };
}

/** 남의 코드를 옮겨 둔 폴더와 시험 자료. 이 저장소가 쓰는 스택이 아니다. */
const FOREIGN =
	/(?:^|\/)(?:node_modules|bower_components|vendor|third_party|testdata|__fixtures__|fixtures|\.yarn)\//;

/** 안을 볼 필요가 없는 폴더. */
export const isForeignDir = (path: string): boolean =>
	FOREIGN.test(`${path}/`) || path.split('/').at(-1) === '.git';
/** 예제와 시험. 읽기는 하지만 한도가 모자라면 나중으로 미룬다. */
const SECONDARY =
	/(?:^|\/)(?:examples?|samples?|templates?|tests?|__tests__|e2e|docs?|benchmarks?)\//;

/** 위 폴더의 것까지 알아야 버전이 정해지는 종류. */
const INHERITED: ReadonlySet<FileKind> = new Set<FileKind>([
	'packageJson',
	'pom',
	'gradle',
	'pyproject',
	'cargoToml',
	'gradleCatalog'
]);

const dirOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf('/')));
const isAbove = (dir: string, path: string) => !dir || path.startsWith(`${dir}/`);
const depthOf = (path: string) => path.split('/').length;

export type Selection = { files: TreeEntry[]; context: string[]; skipped: number };

/** 읽을 파일을 고른다. 데이터베이스와 서버가 적힌 컴포즈를 먼저, 그다음은 맨 위 폴더에
 * 가까운 것부터 한도까지다. scope는 주소가 가리킨 폴더나 파일이다. */
export function selectFiles(entries: TreeEntry[], scope = ''): Selection {
	const known = entries.flatMap(({ path, size }) => {
		const kind = FOREIGN.test(path) ? undefined : kindOf(path);
		return kind ? [{ path, size, kind }] : [];
	});
	const inScope = (path: string) => !scope || path === scope || path.startsWith(`${scope}/`);
	const wanted = known
		.filter(({ path, kind }) => inScope(path) && !isSupporting(kind))
		.toSorted(
			(a, b) =>
				Number(SECONDARY.test(a.path)) - Number(SECONDARY.test(b.path)) ||
				Number(b.kind === 'compose') - Number(a.kind === 'compose') ||
				depthOf(a.path) - depthOf(b.path) ||
				(a.path < b.path ? -1 : 1)
		);

	const picked = new Map<string, TreeEntry>();
	const context = new Set<string>();
	let bytes = 0;
	const skipped = new Set<string>();
	const take = (entry: TreeEntry): boolean => {
		if (picked.has(entry.path)) return true;
		const fits =
			picked.size < LIMITS.files &&
			entry.size <= LIMITS.fileBytes &&
			bytes + entry.size <= LIMITS.totalBytes;
		if (!fits) return false;
		picked.set(entry.path, entry);
		bytes += entry.size;
		return true;
	};
	for (const entry of wanted) {
		if (!take(entry)) {
			skipped.add(entry.path);
			continue;
		}
		for (const near of known) {
			const helps = isSupporting(near.kind) || (!inScope(near.path) && INHERITED.has(near.kind));
			// 버전 카탈로그는 gradle/ 폴더 안에 있지만 그 위 폴더의 것이다.
			const dir = near.kind === 'gradleCatalog' ? dirOf(dirOf(near.path)) : dirOf(near.path);
			if (!helps || !isAbove(dir, entry.path)) continue;
			if (!take(near)) skipped.add(near.path);
			else if (!isSupporting(near.kind)) context.add(near.path);
		}
	}
	// 직접 적은 파일 없이 잠금 파일만 있는 저장소.
	if (!wanted.length) {
		for (const entry of known.filter(({ path }) => inScope(path)))
			if (!take(entry)) skipped.add(entry.path);
	}
	return { files: [...picked.values()], context: [...context], skipped: skipped.size };
}

async function fetchFiles(
	fetcher: typeof fetch,
	{ owner, repository }: RepositoryAddress,
	ref: string,
	entries: TreeEntry[]
): Promise<InputFile[]> {
	const base = `https://raw.githubusercontent.com/${owner}/${repository}/${encodePath(ref.split('/'))}`;
	const files: InputFile[] = [];
	const queue = [...entries];
	const work = async () => {
		for (let entry = queue.shift(); entry; entry = queue.shift()) {
			const response = await request(fetcher, `${base}/${encodePath(entry.path.split('/'))}`);
			const limit = limitOf(response);
			if (limit) throw limit;
			if (!response.ok) continue;
			const text = await response.text().catch(() => {
				throw new RepositoryError('network');
			});
			if (text.length <= LIMITS.fileBytes) files.push({ path: entry.path, text });
		}
	};
	await Promise.all(Array.from({ length: CONCURRENCY }, work));
	const order = new Map(entries.map(({ path }, index) => [path, index]));
	return files.toSorted((a, b) => (order.get(a.path) ?? 0) - (order.get(b.path) ?? 0));
}

export async function loadRepository(
	address: RepositoryAddress,
	fetcher: typeof fetch = fetch
): Promise<RepositoryFiles> {
	const { owner, repository, rest } = address;
	let ref = 'HEAD';
	let scope = '';
	let tree: Tree | undefined;
	if (!rest.length) tree = await fetchTree(fetcher, address, ref, true);
	for (let length = 1; !tree && length <= Math.min(rest.length, MAX_REF_SEGMENTS); length++) {
		ref = rest.slice(0, length).join('/');
		scope = rest.slice(length).join('/');
		tree = await fetchTree(fetcher, address, ref, true);
	}
	if (!tree) throw new RepositoryError('missing');

	let { entries } = tree;
	if (tree.truncated) {
		// 잘린 목록에는 맨 위 폴더의 파일도 빠질 수 있다. 가리킨 폴더의 목록만 한 번 더 묻는다.
		const near = await fetchTree(fetcher, address, scope ? `${ref}:${scope}` : ref, false);
		const prefix = scope ? `${scope}/` : '';
		const seen = new Set(entries.map(({ path }) => path));
		const added = (near?.entries ?? [])
			.map(({ path, size }) => ({ path: prefix + path, size }))
			.filter(({ path }) => !seen.has(path));
		entries = [...entries, ...added];
	}
	const selection = selectFiles(entries, scope);
	if (!selection.files.length) throw new RepositoryError('empty');
	const files = await fetchFiles(fetcher, address, ref, selection.files);
	return {
		name: `${owner}/${repository}`,
		files,
		context: selection.context,
		skipped: selection.skipped + selection.files.length - files.length,
		truncated: tree.truncated
	};
}
