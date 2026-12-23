<!-- 아직 등록되지 않은 스택의 전체 목록. -->
<script lang="ts">
	import { Dialog, TableScroll } from '#lib/design/index.ts';
	import { useMessages } from '#lib/i18n/index.ts';
	import type { UnregisteredRow } from '#lib/stack/report.ts';
	import { breakable } from '../cells.svelte';
	import StackName from './StackName.svelte';
	import { filesText, sourceText } from './text.ts';

	type Props = {
		open: boolean;
		rows: UnregisteredRow[];
		onclose: () => void;
	};

	let { open, rows, onclose }: Props = $props();

	const m = useMessages();

	/** 공유받은 목록에는 파일 이름이 없다. */
	const hasFiles = $derived(rows.some(({ files }) => files.length));
</script>

<Dialog.Root {open} {onclose}>
	<Dialog.Header>
		<Dialog.Title>{m.check.unregistered.count(rows.length)}</Dialog.Title>
		<p>{m.check.unregistered.lead}</p>
	</Dialog.Header>
	<Dialog.Content flush>
		<TableScroll variant="dialog" label={m.check.unregistered.title}>
			<thead>
				<tr>
					<th class="name">{m.check.stack}</th>
					<th class="written">{m.check.columns.written}</th>
					{#if hasFiles}<th>{m.check.columns.files}</th>{/if}
				</tr>
			</thead>
			<tbody>
				{#each rows as row (row.ids[0])}
					<tr>
						<td>
							<StackName>
								<b>{@render breakable(row.name)}</b>
								{#snippet detail()}{sourceText(row.source, m)}{/snippet}
							</StackName>
						</td>
						<td class="strong">{row.written || '-'}</td>
						{#if hasFiles}<td>{filesText(row.files, m)}</td>{/if}
					</tr>
				{/each}
			</tbody>
		</TableScroll>
	</Dialog.Content>
</Dialog.Root>

<style>
	b {
		color: var(--color-text);
		font-weight: var(--font-weight-bold);
	}

	.name {
		width: 46%;
	}

	.written {
		width: 22%;
	}
</style>
