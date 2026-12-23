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
		onclose: () => void;
	};

	let { row, onclose }: Props = $props();

	const m = useMessages();

	let cve = $state('');

	const selected = $derived(row?.vulnerabilities.find(({ id }) => id === cve));
	const title = $derived(row ? `${row.name} ${row.version}` : '');

	function close() {
		cve = '';
		onclose();
	}
</script>

<Dialog.Root open={row !== undefined} onclose={close}>
	{#if row && selected}
		<VulnerabilityPane
			summary={{ name: row.name, ecosystem: row.library.source }}
			vulnerability={selected}
			packageName={row.name}
			current={row.version}
			back={{ label: m.dialog.listOf(title), onclick: () => (cve = '') }}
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
				q=""
				onopen={(id) => (cve = id)}
			/>
		</Dialog.Content>
	{/if}
</Dialog.Root>
