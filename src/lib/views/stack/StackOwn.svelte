<!-- 내 스택을 넣고, 점검하고, 고치는 흐름. 결과 화면인지는 주소의 view가 정한다. -->
<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { browser } from '$app/env';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { PackageData } from '#lib/data/types.ts';
	import { useLocale, useMessages } from '#lib/i18n/index.ts';
	import type { StackCatalog, StackProduct } from '#lib/stack/catalog.ts';
	import type { StackClient } from '#lib/stack/client.ts';
	import type { Inspected, InputSource, NothingFound } from '#lib/stack/inspect.ts';
	import { slugsOf } from '#lib/stack/items.ts';
	import { allowSending } from '#lib/stack/libraries.ts';
	import { LibraryChecker } from '#lib/stack/library-checks.svelte.ts';
	import { buildReport, type StackData } from '#lib/stack/report.ts';
	import {
		addByHand,
		emptySession,
		pickVersion,
		removeItems,
		restoreSession,
		rowToFill,
		saveSession,
		type StackSession
	} from '#lib/stack/session.ts';
	import { patchSearch, type CheckQuery, type QueryPatch } from '#lib/view/query.ts';
	import AddDialog from './AddDialog.svelte';
	import StackInput, { type InputProblem } from './StackInput.svelte';
	import StackLoading from './StackLoading.svelte';
	import StackResult from './StackResult.svelte';
	import { filesText } from './text.ts';

	type Props = {
		client: StackClient;
		query: CheckQuery;
		onpatch: (patch: QueryPatch) => void;
	};

	let { client, query, onpatch }: Props = $props();

	const m = useMessages();
	const lang = useLocale();

	let session = $state.raw<StackSession | undefined>(browser ? restoreSession() : undefined);
	/** 결과를 만든 파일의 내용. 파일을 더할 때 함께 다시 읽는다. 저장하지 않아 새로 고치면 없어진다. */
	let sources: Inspected['sources'] | undefined;
	let catalog = $state.raw<StackCatalog>();
	let data = $state.raw<StackData>(new Map());
	/** 파일을 읽는 중이다. */
	let reading = $state(false);
	/** 결과에 더할 파일을 읽는 중이다. */
	let joining = $state(false);
	let joinProblem = $state('');
	/** 결과에 쓸 데이터를 받았다. */
	let ready = $state(false);
	let adding = $state(false);
	let over = $state(false);
	let fresh = $state('');

	const libraries = untrack(() => new LibraryChecker(client));

	let address = $state('');
	let text = $state('');
	let pasting = $state(false);
	let problem = $state.raw<InputProblem>();
	let result = $state<StackResult>();

	const report = $derived(
		session && catalog ? buildReport(session.items, data, catalog, libraries.results) : undefined
	);
	const phase = $derived(
		reading || (query.result && session && !ready)
			? 'loading'
			: query.result && report
				? 'result'
				: 'input'
	);

	/** 늦게 끝난 앞선 점검이 새 점검을 덮어쓰지 않게 한다. */
	let run = 0;
	onDestroy(() => run++);

	/** 화면이 바뀌면 제목부터 읽히게 한다. 처음 열었을 때는 초점을 건드리지 않는다. */
	let moved = false;
	const focusTitle: Attachment<HTMLElement> = (element) => {
		if (moved) element.focus({ preventScroll: true });
	};

	async function prepare(next: StackSession): Promise<void> {
		const [found, loaded] = await Promise.all([
			client.catalog(),
			client.products(slugsOf(next.items)),
			libraries.checkFirst(next.items)
		]);
		data = loaded;
		catalog = found;
		ready = true;
	}

	/** 새로 고침이나 뒤로 가기로 결과에 왔다. */
	afterNavigate(() => {
		problem = undefined;
		if (!query.result || !session || ready) return;
		prepare(session).catch(() => {
			problem = { message: m.check.errors.data, field: 'files' };
			session = undefined;
		});
	});

	async function openResult() {
		moved = true;
		// 초점은 focusTitle이 옮긴다. 라우터에 맡기면 문서 맨 앞으로 간다.
		await goto(`${page.url.pathname}?view=result`, { reset: false });
		scrollTo(0, 0);
	}

	function explain(found: NothingFound, field: InputProblem['field']): string {
		if (found.kind === 'broken') return m.check.errors.broken(found.files.join(', '));
		if (found.kind === 'skipped') return m.check.notes.skippedFiles(found.count);
		if (found.kind === 'ambiguous') return m.check.notes.mixedNames;
		if (found.kind === 'noFiles' && field === 'text') return m.check.errors.unknownText;
		return m.check.errors[found.kind];
	}

	/** 읽어서 결과를 연다. 읽지 못하면 까닭을 적고 넣은 값을 그대로 둔다. */
	async function check(field: InputProblem['field'], read: () => Promise<InputSource | string>) {
		const mine = ++run;
		reading = true;
		moved = true;
		problem = undefined;
		scrollTo(0, 0);
		const message = await (async () => {
			const source = await read();
			if (typeof source === 'string') return source;
			const [{ inspect }, found] = await Promise.all([
				import('#lib/stack/inspect.ts'),
				client.catalog()
			]);
			const inspected = await inspect(source, found, client.bootBom);
			if ('kind' in inspected) return explain(inspected, field);
			await prepare(inspected.session);
			if (mine !== run) return undefined;
			({ session, sources } = inspected);
			saveSession(session);
			fresh = '';
			joinProblem = '';
			await openResult();
			return undefined;
		})().catch(() => m.check.errors.data);
		if (mine !== run) return;
		reading = false;
		if (message) problem = { message, field };
	}

	const clock = (time: Date) =>
		time.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

	async function checkRepository() {
		address = address.trim();
		const { loadRepository, parseRepositoryAddress, RepositoryError } = await import(
			'#lib/stack/github.ts'
		);
		const target = parseRepositoryAddress(address);
		if (!target) {
			problem = {
				message: address ? m.check.errors.invalidAddress : m.check.errors.emptyAddress,
				field: 'address'
			};
			return;
		}
		await check('address', async () => {
			try {
				return { origin: 'repository', ...(await loadRepository(target)) };
			} catch (error) {
				if (!(error instanceof RepositoryError)) throw error;
				if (error.kind !== 'limit') return m.check.errors[error.kind];
				return m.check.errors.limit(error.resetAt && clock(error.resetAt));
			}
		});
	}

	const readPicked = async (files: File[]): Promise<InputSource> => {
		const { readPicked: read } = await import('#lib/stack/files.ts');
		return { origin: 'files', ...(await read(files)) };
	};

	const checkFiles = (files: File[]) => check('files', () => readPicked(files));

	/** 결과에 파일을 더한다. 더하지 못하면 까닭만 적고 나온 결과는 그대로 둔다. */
	async function join(read: () => Promise<InputSource>) {
		if (joining) return;
		const mine = ++run;
		joining = true;
		joinProblem = '';
		const message = await (async () => {
			const [source, { extend, sourcesOf }, found] = await Promise.all([
				read(),
				import('#lib/stack/inspect.ts'),
				client.catalog()
			]);
			for (;;) {
				const base = session;
				if (mine !== run || !base) return undefined;
				const next = await extend(
					{ session: base, sources: sources ?? sourcesOf(base) },
					source,
					found,
					client.bootBom
				);
				if ('kind' in next) return explain(next, 'files');
				const loaded = await client.products(slugsOf(next.session.items));
				// 데이터를 받는 사이에 버전을 고르거나 스택을 넣었으면 그 결과에 다시 더한다.
				if (session !== base) continue;
				if (mine !== run) return undefined;
				data = loaded;
				catalog = found;
				({ session, sources } = next);
				saveSession(session);
				fresh = '';
				adding = false;
				if (query.kind || query.status) onpatch({ kind: '', status: '' });
				result?.announce(m.check.notices.files(next.added));
				void recheck();
				return undefined;
			}
		})().catch(() => m.check.errors.data);
		joining = false;
		if (mine === run && message) joinProblem = message;
	}

	const checkText = () =>
		check('text', async () => ({
			origin: 'files',
			files: [{ path: m.check.paste.source, text }],
			skipped: 0,
			truncated: false
		}));

	const accepting = $derived(phase === 'result' || (phase === 'input' && !adding && !pasting));

	const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false;

	function drag(event: DragEvent) {
		if (!event.dataTransfer || !hasFiles(event)) return;
		// 받지 않는 화면에 놓아도 브라우저가 그 파일을 열어 페이지를 떠나지 않게 한다.
		event.preventDefault();
		event.dataTransfer.dropEffect = accepting ? 'copy' : 'none';
		over = accepting;
	}

	function drop(event: DragEvent) {
		if (!event.dataTransfer || !hasFiles(event)) return;
		event.preventDefault();
		over = false;
		if (!accepting) return;
		// 놓은 것은 이 이벤트가 끝나면 볼 수 없어, 모듈을 기다리기 전에 꺼낸다.
		const { files, items } = event.dataTransfer;
		const plain = [...files];
		const entries = [...items].flatMap((item) => item.webkitGetAsEntry?.() ?? []);
		const read = async (): Promise<InputSource> => {
			const { readDropped } = await import('#lib/stack/files.ts');
			return { origin: 'files', ...(await readDropped(plain, entries)) };
		};
		void (phase === 'result' ? join(read) : check('files', read));
	}

	const notes = $derived.by(() => {
		if (!session) return [];
		const { origin, skipped, skippedAdded, truncated, mixedNames, unreadable, dropped } = session;
		return [
			...(skipped
				? [
						origin === 'repository'
							? m.check.notes.skippedRepository(skipped)
							: m.check.notes.skippedFiles(skipped)
					]
				: []),
			...(skippedAdded ? [m.check.notes.skippedFiles(skippedAdded)] : []),
			...(truncated ? [m.check.notes.truncated] : []),
			...(mixedNames ? [m.check.notes.mixedNames] : []),
			...(unreadable.length ? [m.check.notes.unreadable(filesText(unreadable, m, 10))] : []),
			...(dropped ? [m.check.notes.dropped(dropped)] : [])
		];
	});

	function update(items: StackSession['items'], changed = '') {
		session = { ...(session ?? emptySession()), items };
		fresh = changed;
		saveSession(session);
	}

	/** 입력 화면에서 열면 새 목록을 시작한다. 하나라도 넣기 전에는 앞선 결과를 지우지 않는다. */
	function openAdd() {
		if (phase === 'input') {
			session = emptySession();
			sources = undefined;
		}
		joinProblem = '';
		adding = true;
		client.catalog().then(
			(found) => (catalog = found),
			() => {
				adding = false;
				problem = { message: m.check.errors.data, field: 'files' };
			}
		);
	}

	async function closeAdd() {
		const starting = phase === 'input';
		adding = false;
		if (!starting) return;
		if (session?.items.length) {
			ready = true;
			await openResult();
		} else {
			session = restoreSession();
			ready = false;
		}
	}

	function add({ slug, name }: StackProduct, version: string, pkg: PackageData) {
		data = new Map(data).set(slug, pkg);
		const fill = report && rowToFill(report.unknown, slug, version);
		const { items, id } = addByHand(session?.items ?? [], { slug, name, version }, fill);
		update(items, id);
		if (query.kind || query.status) onpatch({ kind: '', status: '' });
	}

	async function recheck(items = session?.items ?? []) {
		await libraries.check(items);
	}

	/** 사용자가 보내도 된다고 했다. 새로 고쳐도 지금 있는 것은 다시 묻지 않는다. */
	async function ask() {
		if (!session) return;
		update(allowSending(session.items), fresh);
		await recheck();
	}

	async function retry() {
		if (session) await prepare(session);
	}
</script>

<svelte:document
	ondragenter={drag}
	ondragover={drag}
	ondragleave={(event) => {
		if (!event.relatedTarget) over = false;
	}}
	ondrop={drop}
/>

{#if phase === 'loading'}
	<StackLoading title={m.check.open} lead={m.check.loading.checking} attach={focusTitle} />
{:else if phase === 'result' && report && session && catalog}
	<StackResult
		bind:this={result}
		title={session.name ?? m.check.result.mine}
		{report}
		{data}
		icons={catalog.icons}
		read={session.read}
		{notes}
		problem={adding ? undefined : joinProblem}
		over={over && !adding}
		{query}
		{onpatch}
		textsOf={client.texts}
		onretry={() => void retry()}
		pending={libraries.pending}
		onask={ask}
		onrecheck={() => void recheck()}
		{fresh}
		attachTitle={focusTitle}
		actions={{
			pick: (row, version) => {
				const ids = 'entry' in row ? (row.editable?.ids ?? []) : row.ids;
				update(pickVersion(session?.items ?? [], ids, version), version ? ids[0] : '');
			},
			remove: (row) => update(removeItems(session?.items ?? [], row.editable?.ids ?? [])),
			openAdd
		}}
	/>
{:else}
	<StackInput
		{address}
		{text}
		{pasting}
		{problem}
		{over}
		onaddress={(next) => (address = next)}
		ontext={(next) => (text = next)}
		onpasting={(next) => {
			pasting = next;
			problem = undefined;
		}}
		onrepository={() => void checkRepository()}
		onfiles={(files) => void checkFiles(files)}
		onpaste={() => void checkText()}
		onadd={openAdd}
	/>
{/if}

<AddDialog
	open={adding}
	{catalog}
	{report}
	starting={phase === 'input'}
	onfiles={phase === 'result' ? (files) => void join(() => readPicked(files)) : undefined}
	{over}
	reading={joining}
	fileProblem={joinProblem}
	loadProduct={client.product}
	onadd={add}
	onremove={(row) => update(removeItems(session?.items ?? [], row.editable?.ids ?? []))}
	onclose={() => void closeAdd()}
/>
