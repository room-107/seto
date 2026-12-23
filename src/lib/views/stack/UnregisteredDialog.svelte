<!-- 아직 등록되지 않은 스택의 전체 목록. -->
<script lang="ts">
	import { Dialog, TableScroll } from '#lib/design/index.ts';
	import { useMessages } from '#lib/i18n/index.ts';
	import type { UnregisteredRow } from '#lib/stack/report.ts';
	import { wrappable } from '../cells.svelte';
	import StackName from './StackName.svelte';
	import { filesText, sourceText } from './text.ts';

	type Props = {
		open: boolean;
		rows: UnregisteredRow[];
		onclose: () => void;
	};

	let { open, rows, onclose }: Props = $props();

	const m = useMessages();

	const reasonOf = ({ reason, detail }: UnregisteredRow) => {
		switch (reason) {
			case 'notLibrary':
			case 'waiting':
			case 'unpublished':
			case 'failed':
				return m.check.unregistered.reasons[reason];
			default:
				return m.check.unknown.reasons[reason](detail);
		}
	};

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
					<th>{m.check.columns.reason}</th>
					{#if hasFiles}<th class="files">{m.check.columns.files}</th>{/if}
				</tr>
			</thead>
			<tbody>
				{#each rows as row (row.ids[0])}
					<tr>
						<td>
							<StackName>
								<b>{@render wrappable(row.name)}</b>
								{#snippet detail()}
									{sourceText(row.source, m)}
									{#if hasFiles}<span class="inline-files">{filesText(row.files, m)}</span>{/if}
								{/snippet}
							</StackName>
						</td>
						<td class="strong">{row.written || '-'}</td>
						<td>{reasonOf(row)}</td>
						{#if hasFiles}<td class="files">{filesText(row.files, m)}</td>{/if}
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
		width: 36%;
	}

	.written {
		width: 16%;
	}

	.inline-files {
		display: none;
	}

	/* 좁은 화면에서는 찾은 파일을 이름 아래에 적는다. */
	@media (max-width: 760px) {
		.name {
			width: 46%;
		}

		.written {
			width: 24%;
		}

		.files {
			display: none;
		}

		.inline-files {
			display: block;
		}
	}
</style>
