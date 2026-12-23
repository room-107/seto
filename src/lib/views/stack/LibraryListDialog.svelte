<!-- OSV에서 바로 확인한 라이브러리의 취약점 목록과 상세. 글은 OSV의 영어 원문이다. -->
<script lang="ts">
	import { Dialog } from '#lib/design/index.ts';
	import { useMessages } from '#lib/i18n/index.ts';
	import type { LibraryRow } from '#lib/stack/report.ts';
	import VulnerabilityList from '../VulnerabilityList.svelte';
	import VulnerabilityPane from '../VulnerabilityPane.svelte';

	type Props = {
		/** 연 줄. 없으면 닫혀 있다. */
		row?: LibraryRow;
		/** 상세를 연 취약점 번호. */
		cve: string;
		onselect: (cve: string) => void;
		onclose: () => void;
	};

	let { row, cve, onselect, onclose }: Props = $props();

	const m = useMessages();

	const selected = $derived(row?.vulnerabilities.find(({ id }) => id === cve));
	const title = $derived(row ? `${row.name} ${row.version}` : '');
</script>

<Dialog.Root open={row !== undefined} {onclose}>
	{#if row && selected}
		<VulnerabilityPane
			summary={{ name: row.name, ecosystem: row.library.source }}
			vulnerability={selected}
			packageName={row.packages?.get(cve) ?? row.name}
			current={row.version}
			back={{ label: m.dialog.listOf(title), onclick: () => onselect('') }}
			shareUrl={() => selected.links[0].url}
		/>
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
			<p>{m.check.osv.listLead}</p>
		</Dialog.Header>
		<Dialog.Content flush>
			<VulnerabilityList
				vulnerabilities={row.vulnerabilities}
				packageOf={(id) => row.packages?.get(id)}
				q=""
				onopen={onselect}
			/>
		</Dialog.Content>
	{/if}
</Dialog.Root>
