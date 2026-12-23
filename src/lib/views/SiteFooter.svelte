<!-- 화면 맨 아래의 푸터. 데이터 출처를 적는다(GitHub Advisory Database는 CC BY 4.0이라 출처를 밝혀야 한다). -->
<script lang="ts">
	import { page } from '$app/state';
	import { formatUpdatedAt } from '#lib/format.ts';
	import { useMessages } from '#lib/i18n/index.ts';

	const m = useMessages();

	/** 마지막 수집 시각. 없는 주소의 안내 화면에서는 데이터를 받지 못해 적지 않는다. */
	const updated = $derived(
		typeof page.data.updatedAt === 'string' ? formatUpdatedAt(page.data.updatedAt) : undefined
	);

	const SOURCES = [
		['OSV', 'https://osv.dev'],
		['GitHub Advisory Database (CC BY 4.0)', 'https://github.com/advisories'],
		['NVD', 'https://nvd.nist.gov'],
		['FIRST EPSS', 'https://www.first.org/epss/'],
		['CISA KEV', 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog']
	] as const;
</script>

<footer>
	<div class="container">
		<p>
			{m.footer.credits}:
			{#each SOURCES as [name, url], index (url)}
				<a href={url} target="_blank" rel="noopener">{name}</a>{index < SOURCES.length - 1 ? ', ' : ''}
			{/each},
			<a href="https://github.com/CVEProject/cvelistV5" target="_blank" rel="noopener"
				>{m.footer.cveRecords}</a
			>
		</p>
		{#if updated}<p class="updated">{m.footer.updated(updated)}</p>{/if}
	</div>
</footer>

<style>
	footer {
		margin-top: var(--space-12);
		padding-block: var(--space-5);
		border-top: 1px solid var(--color-border);
		/* 본문 바탕보다 한 단계 어둡게 해서 본문과 구분한다. 글자는 그만큼 진하게 한다. */
		background: var(--color-surface-footer);
		font-size: var(--font-size-sm);
		color: var(--color-text-muted);
	}

	.container {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-1) var(--space-6);
	}

	.updated {
		flex: none;
	}

	@media (max-width: 760px) {
		.container {
			flex-direction: column;
			padding-inline: var(--gutter);
		}
	}
</style>
