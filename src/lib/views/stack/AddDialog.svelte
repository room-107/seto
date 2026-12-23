<!-- 스택과 버전을 손으로 넣는 모달. 닫지 않고 여러 개를 이어서 넣을 수 있다. -->
<script lang="ts">
	import { tick } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import type { PackageData } from '#lib/data/types.ts';
	import {
		Button,
		Combobox,
		Dialog,
		Icon,
		PackageLogo,
		type ComboboxOption
	} from '#lib/design/index.ts';
	import { useMessages } from '#lib/i18n/index.ts';
	import type { StackCatalog, StackProduct } from '#lib/stack/catalog.ts';
	import { isListed, type ListedRow, type StackReport } from '#lib/stack/report.ts';
	import { versionsInUse } from '#lib/stack/report.ts';
	import SupportedFiles from './SupportedFiles.svelte';
	import { verdictOf } from './text.ts';

	type Props = {
		open: boolean;
		/** 받는 동안에는 없다. */
		catalog?: StackCatalog;
		report?: StackReport;
		loadProduct: (slug: string) => Promise<PackageData>;
		/** 입력 화면에서 열었다. 넣은 것이 있으면 닫을 때 결과로 간다. */
		starting: boolean;
		/** 결과에 파일을 더한다. 입력 화면에는 파일을 놓는 자리가 따로 있어 주지 않는다. */
		onfiles?: (files: File[]) => void;
		/** 화면 위로 파일을 끌고 있다. */
		over?: boolean;
		/** 파일을 읽는 중이다. */
		reading?: boolean;
		/** 파일을 더하지 못한 까닭. */
		fileProblem?: string;
		onadd: (product: StackProduct, version: string, data: PackageData) => void;
		onremove: (row: ListedRow) => void;
		onclose: () => void;
	};

	let {
		open,
		catalog,
		report,
		loadProduct,
		starting,
		onfiles,
		over = false,
		reading = false,
		fileProblem,
		onadd,
		onremove,
		onclose
	}: Props = $props();

	const m = useMessages();
	const formId = $props.id();

	let slug = $state('');
	let version = $state('');
	let data = $state.raw<PackageData>();
	let problem = $state<{ field: 'product' | 'version'; message: string }>();
	let announcement = $state('');

	let fileInput: HTMLInputElement | undefined;
	const bindFileInput: Attachment<HTMLInputElement> = (element) => {
		fileInput = element;
	};

	let productField = $state<Combobox>();
	let versionField = $state<Combobox>();

	const products = $derived(catalog?.products ?? []);
	const product = $derived(products.find((candidate) => candidate.slug === slug));

	/** 이름이 같은 것(Redis, redis)은 가릴 수 있게 라이브러리 쪽에 종류를 붙인다. */
	const nameOf = $derived.by(() => {
		const counts = new Map<string, number>();
		for (const { name } of products) {
			const key = name.toLowerCase();
			counts.set(key, (counts.get(key) ?? 0) + 1);
		}
		return ({ name, ecosystem }: StackProduct) =>
			ecosystem === 'db' || counts.get(name.toLowerCase()) === 1 ? name : `${name} (${ecosystem})`;
	});

	const rows = $derived((report?.rows ?? []).filter(isListed));
	const listed = $derived(
		new Set(
			[...rows, ...(report?.unknown ?? [])].flatMap((row) =>
				row.product ? [row.product.slug] : []
			)
		)
	);
	const productOptions = $derived<ComboboxOption[]>(
		products.map((candidate) => ({
			value: nameOf(candidate),
			note: listed.has(candidate.slug) ? m.check.adding.listed : m.roles[candidate.role]
		}))
	);

	const used = $derived(report && slug ? versionsInUse(report, slug) : new Set<string>());

	/** 정식 버전을 먼저 놓는다. 프리릴리스는 글자를 쳐서 찾는다. */
	const versionOptions = $derived.by<ComboboxOption[]>(() => {
		const versions = data?.versions ?? [];
		const noteOf = (each: (typeof versions)[number]) =>
			used.has(each.version)
				? m.check.adding.listed
				: each.version === product?.latest
					? m.check.adding.latest
					: each.eol
						? m.package.eol.label
						: undefined;
		return [
			...versions.filter(({ prerelease }) => !prerelease),
			...versions.filter(({ prerelease }) => prerelease)
		].map((each) => ({ value: each.version, note: noteOf(each) }));
	});

	const waiting = $derived(
		report?.unknown.find((row) => row.product?.slug === slug && row.candidates?.length)
	);
	const advice = $derived.by(() => {
		if (!slug || problem?.field === 'version') return '';
		if (waiting) return m.check.adding.fills(waiting.written);
		return used.size ? m.check.adding.another([...used].join(', ')) : '';
	});

	const added = $derived(
		rows
			.filter(({ addedAt }) => addedAt !== undefined)
			.toSorted((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0))
	);

	async function load(target: string): Promise<boolean> {
		const loaded = await loadProduct(target).catch(() => undefined);
		if (slug !== target) return false;
		data = loaded;
		if (!loaded) problem = { field: 'version', message: m.package.loadFailed };
		return Boolean(loaded);
	}

	async function chooseProduct(name: string) {
		slug = products.find((candidate) => nameOf(candidate) === name)?.slug ?? '';
		version = '';
		data = undefined;
		problem = undefined;
		await tick();
		versionField?.openList();
		await load(slug);
	}

	function chooseVersion(next: string) {
		version = next;
		problem = used.has(next)
			? { field: 'version', message: m.check.adding.duplicate }
			: undefined;
	}

	async function submit() {
		if (!product) {
			problem = { field: 'product', message: m.check.adding.needProduct };
			productField?.focus();
			return;
		}
		if (!data) {
			problem = undefined;
			await load(product.slug);
			return;
		}
		if (!version || used.has(version)) {
			problem = {
				field: 'version',
				message: version ? m.check.adding.duplicate : m.check.adding.needVersion
			};
			versionField?.focus();
			return;
		}
		const [chosen, picked] = [product, version];
		onadd(chosen, picked, data);
		clear();
		await tick();
		productField?.focus();
		const row = rows.find(
			(each) => each.product.slug === chosen.slug && each.entry.version === picked
		);
		if (row) announcement = m.check.adding.announce(chosen.name, picked, verdictOf(row, m));
	}

	function clear() {
		slug = '';
		version = '';
		data = undefined;
		problem = undefined;
	}

	function close() {
		clear();
		announcement = '';
		onclose();
	}
</script>

<Dialog.Root {open} narrow tall onclose={close}>
	<Dialog.Header><Dialog.Title>{m.check.add}</Dialog.Title></Dialog.Header>
	<form
		id={formId}
		novalidate
		onsubmit={(event) => {
			event.preventDefault();
			void submit();
		}}
	>
		<Combobox
			bind:this={productField}
			autofocus
			label={m.check.adding.product}
			placeholder={m.check.adding.productPlaceholder}
			emptyLabel={catalog ? m.check.adding.noProduct : m.check.loading.label}
			moreLabel={m.check.adding.moreProducts}
			options={productOptions}
			value={product ? nameOf(product) : ''}
			error={problem?.field === 'product' ? problem.message : undefined}
			onchange={(name) => void chooseProduct(name)}
		/>
		<Combobox
			bind:this={versionField}
			align="end"
			disabled={!slug}
			label={m.check.adding.version}
			placeholder={m.compare.placeholder}
			emptyLabel={data || problem ? m.compare.noMatch : m.package.loading}
			moreLabel={m.compare.moreOptions}
			options={versionOptions}
			value={version}
			error={problem?.field === 'version' ? problem.message : undefined}
			onchange={chooseVersion}
		/>
		{#if advice}<p class="advice">{advice}</p>{/if}
	</form>
	{#if onfiles}
		<div class={['files', { over }]}>
			<Button onclick={() => fileInput?.click()}>{m.check.drop.choose}</Button>
			<p>
				{#if reading}
					{m.check.loading.lead}
				{:else if over}
					{m.check.drop.overResult}
				{:else}
					<span class="wide-only">{m.check.drop.title}</span>
					<SupportedFiles />
				{/if}
			</p>
			{#if fileProblem}<p class="problem" role="alert">{fileProblem}</p>{/if}
			<input
				{@attach bindFileInput}
				type="file"
				multiple
				hidden
				onchange={(event) => {
					const files = [...(event.currentTarget.files ?? [])];
					event.currentTarget.value = '';
					if (files.length) onfiles(files);
				}}
			/>
		</div>
	{/if}
	<div class="added" tabindex="-1">
		<h3>{m.check.adding.added}{#if added.length}{' '}{added.length}{/if}</h3>
		{#if added.length}
			<ul>
				{#each added as row (row.ids[0])}
					<li>
						<PackageLogo
							icon={row.product.icon ? catalog?.icons[row.product.icon] : undefined}
						/>
						<div>
							<b>{row.product.name}</b> <b>{row.entry.version}</b>
							<span class="subline">{verdictOf(row, m)}</span>
						</div>
						<button
							type="button"
							aria-label={m.check.removeItem(row.product.name, row.entry.version)}
							onclick={() => {
								onremove(row);
								productField?.focus();
							}}
						>
							<Icon name="close" />
						</button>
					</li>
				{/each}
			</ul>
		{:else}
			<p>{m.check.adding.none}</p>
		{/if}
	</div>
	<p class="sr-only" role="status">{announcement}</p>
	<Dialog.Footer end>
		<Button onclick={close}>
			{starting && added.length ? m.check.adding.done : m.common.close}
		</Button>
		<Button variant="primary" type="submit" form={formId}>{m.check.adding.submit}</Button>
	</Dialog.Footer>
</Dialog.Root>

<style>
	form {
		position: relative;
		z-index: 2;
		flex: none;
		display: grid;
		grid-template-columns: minmax(0, 1fr) 184px;
		gap: var(--space-2-5);
		align-items: start;
		padding: 0 var(--gutter) var(--space-5);
	}

	.advice {
		grid-column: 1 / -1;
		font-size: var(--font-size-md);
		color: var(--color-text-muted);
	}

	.files {
		flex: none;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		margin: 0 var(--gutter) var(--space-5);
		padding: var(--space-3);
		border: 1px dashed var(--color-border-strong);
		border-radius: var(--radius-md);
		color: var(--color-text-muted);
	}

	.files.over {
		background: var(--color-surface-hover);
		border-color: transparent;
		outline: 2px solid var(--color-accent);
		outline-offset: -1px;
	}

	.files p {
		flex: 1 1 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-2);
	}

	.files .problem {
		flex: none;
		width: 100%;
		color: var(--color-critical-text);
		font-weight: var(--font-weight-semibold);
	}

	.added {
		flex: 1 1 auto;
		min-height: 0;
		padding: var(--space-4) var(--gutter);
		overflow: auto;
		overscroll-behavior: contain;
		border-top: 1px solid var(--color-border);
		outline: 0;
	}

	h3 {
		font-size: var(--font-size-sm);
		font-weight: var(--font-weight-semibold);
		color: var(--color-text-muted);
	}

	.added p {
		margin-top: var(--space-2);
		color: var(--color-text-subtle);
	}

	li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: 54px;
		border-bottom: 1px solid var(--color-border);
	}

	li:last-child {
		border: 0;
	}

	li > div {
		min-width: 0;
		margin-right: auto;
	}

	b {
		font-weight: var(--font-weight-semibold);
	}

	li button {
		flex: none;
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		margin-right: -8px;
		border-radius: var(--radius-md);
		color: var(--color-text-subtle);
	}

	li button:hover {
		background: var(--color-surface-sunken);
		color: var(--color-text);
	}

	li button :global(svg) {
		width: 16px;
		height: 16px;
	}

	@media (max-width: 760px) {
		.wide-only {
			display: none;
		}

		form {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
