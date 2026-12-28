<!-- OSV에서 확인한 라이브러리의 취약점 목록과 상세. 글은 OSV의 영어 원문이다. -->
<script lang="ts">
	import type { Vulnerability } from '#lib/data/types.ts';
	import { Button, Dialog, EmptyState, SkeletonTable } from 'room-107-design-system';
	import { useMessages } from '#lib/i18n/index.ts';
	import type { LibraryRow } from '#lib/stack/report.ts';
	import VulnerabilityList from '../VulnerabilityList.svelte';
	import VulnerabilityPane from '../VulnerabilityPane.svelte';

	type Props = {
		/** 연 줄. 없으면 닫혀 있다. */
		row?: LibraryRow;
		/** 상세를 연 취약점 번호. */
		cve: string;
		/** 목록에 상세 글이 빠져 있으면 받아 온다. name은 걸린 라이브러리의 이름이다. */
		detailOf?: (name: string, vulnerability: Vulnerability) => Promise<Vulnerability>;
		/** 목록 위에 붙이는 설명. */
		lead?: string;
		onselect: (cve: string) => void;
		onclose: () => void;
	};

	let { row, cve, detailOf, lead, onselect, onclose }: Props = $props();

	const m = useMessages();

	const selected = $derived(row?.vulnerabilities.find(({ id }) => id === cve));
	const title = $derived(row ? `${row.name} ${row.version}` : '');
	const back = $derived({ label: m.dialog.listOf(title), onclick: () => onselect('') });

	let attempt = $state(0);
	const detail = $derived.by(() => {
		void attempt;
		if (!row || !selected || !detailOf) return selected;
		return detailOf(row.packages?.get(cve)?.[0] ?? row.name, selected);
	});
</script>

<Dialog.Root open={row !== undefined} {onclose}>
	{#if row && selected}
		{#await detail}
			<Dialog.Header {back} />
			<Dialog.Content><SkeletonTable label={m.dialog.loading} columns={4} /></Dialog.Content>
		{:then opened}
			{#if opened}
				<VulnerabilityPane
					summary={{ name: row.name, ecosystem: row.library.source }}
					vulnerability={opened}
					packageName={row.packages?.get(cve)?.join(', ') ?? row.name}
					current={row.version}
					{back}
					shareUrl={() => opened.links[0].url}
				/>
			{/if}
		{:catch}
			<Dialog.Header {back} />
			<Dialog.Content>
				<EmptyState message={m.dialog.loadFailed}>
					<Button variant="text" onclick={() => attempt++}>{m.package.retry}</Button>
				</EmptyState>
			</Dialog.Content>
		{/await}
	{:else if row}
		<Dialog.Header>
			<Dialog.Title>{title}</Dialog.Title>
			<p>
				{m.dialog.known(row.vulnerabilities.length)}
				{#if row.safe}
					· {m.dialog.safe} <b>{row.safe}</b>
				{:else if row.saferLine}
					· {m.package.saferLine.major} <b>{row.saferLine}</b>
				{/if}
			</p>
			{#if lead}<p>{lead}</p>{/if}
		</Dialog.Header>
		<Dialog.Content flush>
			<VulnerabilityList
				vulnerabilities={row.vulnerabilities}
				packageOf={(id) => row.packages?.get(id)?.join(', ')}
				q=""
				onopen={onselect}
			/>
		</Dialog.Content>
	{/if}
</Dialog.Root>
