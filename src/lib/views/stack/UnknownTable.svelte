<!-- 버전을 하나로 정하지 못해 판정하지 않은 스택의 표. 까닭을 적고, 고를 수 있으면 버전을 고르게 한다. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { TableScroll, type BrandIcon } from 'room-107-design-system';
	import { useLocale, useMessages } from '#lib/i18n/index.ts';
	import type { UnknownRow } from '#lib/stack/report.ts';
	import { patchSearch } from '#lib/view/query.ts';
	import { wrappable } from '../cells.svelte';
	import FileList from './FileList.svelte';
	import StackName from './StackName.svelte';
	import { sourceText } from './text.ts';
	import VersionPicker from './VersionPicker.svelte';

	type Props = {
		rows: UnknownRow[];
		icons: Record<string, BrandIcon>;
		usedBy: (slug: string) => ReadonlySet<string>;
		/** 없으면 버전을 고르지 못하는 표다. */
		onpick?: (row: UnknownRow, version: string) => void;
	};

	let { rows, icons, usedBy, onpick }: Props = $props();

	const m = useMessages();
	const lang = useLocale();

	const pickable = $derived(Boolean(onpick) && rows.some(({ candidates }) => candidates?.length));
</script>

<TableScroll label={m.check.unknown.tableLabel} fixed>
	<thead>
		<tr>
			<th class="key">{m.check.stack}</th>
			<th class="as-written">{m.check.columns.written}</th>
			{#if pickable}<th class="version">{m.check.columns.version}</th>{/if}
			<th>{m.check.columns.reason}</th>
			{#if onpick}<th class="found">{m.check.columns.files}</th>{/if}
		</tr>
	</thead>
	<tbody>
		{#each rows as row (row.ids[0])}
			<tr>
				<td class="key">
					<StackName icon={row.product?.icon ? icons[row.product.icon] : undefined}>
						{#if row.product}
							<a
								href={resolve('/[lang=lang]/[...slug]', { lang, slug: row.product.slug }) +
									patchSearch(new URLSearchParams(), { eol: row.eol })}
							>
								{@render wrappable(row.name)}
							</a>
						{:else}
							{@render wrappable(row.name)}
						{/if}
						{#snippet detail()}
							{row.product ? m.roles[row.product.role] : sourceText(row.source, m)}
						{/snippet}
					</StackName>
				</td>
				<td class="strong"><span class="written">{row.written || '-'}</span></td>
				{#if pickable}
					<td>
						{#if row.product && row.candidates?.length}
							<VersionPicker
								id={row.ids[0]}
								name={row.name}
								versions={row.candidates}
								value=""
								used={usedBy(row.product.slug)}
								initial={m.check.picker.choose}
								wide
								onchange={(version) => onpick?.(row, version)}
							/>
						{:else}
							<span class="faint">-</span>
						{/if}
					</td>
				{/if}
				<td>{m.check.unknown.reasons[row.reason](row.detail)}</td>
				{#if onpick}<td><span class="files"><FileList files={row.files} /></span></td>{/if}
			</tr>
		{/each}
	</tbody>
</TableScroll>

<style>
	tr td.strong {
		color: var(--color-text);
	}

	@media (min-width: 761px) {
		.key {
			width: 280px;
		}

		.as-written,
		.version {
			width: 168px;
		}

		.found {
			width: 220px;
		}
	}

	/* 파일에 적힌 글은 길이를 알 수 없다. 표가 끝없이 넓어지지 않게 안에서 줄을 바꾼다. */
	@media (max-width: 760px) {
		.written,
		.files {
			display: block;
			width: max-content;
			max-width: 360px;
			white-space: normal;
		}
	}
</style>
