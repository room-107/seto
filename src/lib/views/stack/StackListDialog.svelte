<!-- 한 스택의 취약점 목록과 상세. 본체에 걸린 것이 없으면 선택 모듈의 것을 보여준다. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PackageData } from '#lib/data/types.ts';
	import { Button, Dialog, SkeletonTable } from 'room-107-design-system';
	import { useLocale, useMessages } from '#lib/i18n/index.ts';
	import { packageUrl } from '#lib/site.ts';
	import type { ListedRow } from '#lib/stack/report.ts';
	import { localize, type TranslatedTexts } from '#lib/view/localize.ts';
	import { patchSearch } from '#lib/view/query.ts';
	import { recommendedOf } from '#lib/view/compare.ts';
	import { relatedAt } from '#lib/view/related.ts';
	import { lineUnit } from '#lib/view/versions.ts';
	import VulnerabilityList from '../VulnerabilityList.svelte';
	import VulnerabilityPane from '../VulnerabilityPane.svelte';

	type Props = {
		/** 연 줄. 없으면 닫혀 있다. */
		row?: ListedRow;
		data?: PackageData;
		textsOf: (slug: string) => Promise<TranslatedTexts>;
		/** 상세를 연 취약점 번호. */
		cve: string;
		onselect: (cve: string) => void;
		onclose: () => void;
	};

	let { row, data, textsOf, cve, onselect, onclose }: Props = $props();

	const m = useMessages();
	const lang = useLocale();

	const texts = $derived(row ? textsOf(row.product.slug) : undefined);
	const modules = $derived(row !== undefined && !row.vulnerabilities.length);
	const name = $derived(row ? `${row.product.name} ${row.entry.version}` : '');
	const title = $derived(
		row && modules ? m.package.relatedList(row.product.name, row.entry.version) : name
	);

	function listOf(opened: ListedRow, pkg: PackageData, translated: TranslatedTexts) {
		const local = localize(pkg, translated);
		const hits = modules ? relatedAt(local, opened.entry) : [];
		const vulnerabilities = modules
			? hits.map(({ vulnerability }) => vulnerability)
			: opened.entry.vulns.map((index) => local.vulnerabilities[index]);
		const packages = new Map(
			modules
				? hits.map((hit) => [hit.vulnerability.id, hit.packages.join(', ')])
				: vulnerabilities.map(({ id, package: from }) => [id, from])
		);
		return { vulnerabilities, packageOf: (id: string) => packages.get(id) };
	}

	/** 상세의 공유 링크는 제품 화면의 같은 자리다. 내 스택은 들어가지 않는다. */
	const shareUrl = ({ product, entry }: ListedRow, id: string) =>
		packageUrl(lang, product.slug) +
		patchSearch(new URLSearchParams(), {
			eol: Boolean(entry.eol),
			at: entry.version,
			rel: modules,
			cve: id
		});

	/** 권장 버전. 선택 모듈에 취약점이 남아 있으면 그 건수를 붙인다. */
	function recommended({ entry, modulesAfter }: ListedRow): string | undefined {
		const version = recommendedOf(entry);
		return version && modulesAfter ? m.package.withModules(version, modulesAfter) : version;
	}
</script>

{#snippet header(opened: ListedRow)}
	<Dialog.Header>
		<Dialog.Title>{title}</Dialog.Title>
		{#if modules}
			<p>{m.dialog.known(opened.modules.length)}</p>
		{:else}
			<p>
				{m.dialog.known(opened.vulnerabilities.length)} ·
				{#if opened.entry.safe}
					{m.dialog.safe} <b>{recommended(opened)}</b>
				{:else}
					{m.dialog.noSafeInLine[lineUnit(opened.entry.line)]}
					{#if opened.entry.saferLine}
						· {m.package.saferLine[lineUnit(opened.entry.line)]} <b>{recommended(opened)}</b>
					{/if}
				{/if}
			</p>
		{/if}
		{#if opened.entry.eol}
			<p>{opened.entry.eol === true ? m.dialog.eolUndated : m.dialog.eol(opened.entry.eol)}</p>
		{/if}
	</Dialog.Header>
{/snippet}

<Dialog.Root open={row !== undefined} {onclose}>
	{#if row && data && texts}
		{#await texts}
			{@render header(row)}
			<Dialog.Content><SkeletonTable label={m.check.loading.label} columns={4} /></Dialog.Content>
		{:then translated}
			{const list = $derived(listOf(row, data, translated))}
			{const selected = $derived(list.vulnerabilities.find(({ id }) => id === cve))}
			{#if selected}
				<VulnerabilityPane
					summary={row.product}
					vulnerability={selected}
					packageName={list.packageOf(selected.id) ?? row.product.name}
					current={row.entry.version}
					back={{ label: m.dialog.listOf(title), onclick: () => onselect('') }}
					shareUrl={() => shareUrl(row, cve)}
				/>
			{:else}
				{@render header(row)}
				<Dialog.Content flush>
					<VulnerabilityList
						vulnerabilities={list.vulnerabilities}
						packageOf={list.packageOf}
						q=""
						onopen={onselect}
					/>
				</Dialog.Content>
				<Dialog.Footer>
					<Button
						href={resolve('/[lang=lang]/[...slug]', { lang, slug: row.product.slug }) +
							patchSearch(new URLSearchParams(), { eol: Boolean(row.entry.eol) })}
					>
						{m.check.allVersions(row.product.name)}
					</Button>
				</Dialog.Footer>
			{/if}
		{/await}
	{/if}
</Dialog.Root>
