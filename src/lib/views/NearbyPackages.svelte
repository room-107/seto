<!-- 이어 볼 패키지. 패키지 화면끼리 이어 주는 링크라 미리 만든 HTML에도 들어간다. -->
<script lang="ts" module>
	import type { BrandIconRef, PackageSummary } from '#lib/data/types.ts';

	export type NearbyPackage = Pick<
		PackageSummary,
		'slug' | 'latest' | 'latestCount' | 'latestSeverity'
	> & { label: string; icon?: BrandIconRef };
</script>

<script lang="ts">
	import { resolve } from '$app/paths';
	import { PackageLogo, Panel, SectionTitle } from 'room-107-design-system';
	import { useLocale, useMessages } from '#lib/i18n/index.ts';
	import { breakable } from './cells.svelte';

	let { packages }: { packages: NearbyPackage[] } = $props();

	const m = useMessages();
	const lang = useLocale();
</script>

<Panel>
	<SectionTitle title={m.package.nearby} />
	<ul>
		{#each packages as { slug, label, icon, latest, latestCount, latestSeverity } (slug)}
			<li>
				<a href={resolve('/[lang=lang]/[...slug]', { lang, slug })}>
					<PackageLogo {icon} />
					<span class="text">
						<span class="name">{@render breakable(label)}</span>
						<span class="status">
							{latest} · {latestCount
								? m.package.latestAffected(m.severity[latestSeverity], latestCount)
								: m.common.noKnown}
						</span>
					</span>
				</a>
			</li>
		{/each}
	</ul>
</Panel>

<style>
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
		gap: var(--space-3);
		margin-top: var(--space-4);
	}

	a {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		height: 100%;
		padding: var(--space-3);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-md);
		text-decoration: none;
		color: var(--color-text);
	}

	a:hover {
		background: var(--color-surface-sunken);
	}

	.text {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.name {
		display: block;
		font-weight: var(--font-weight-semibold);
	}

	.status {
		font-size: var(--font-size-sm);
		color: var(--color-text-muted);
	}
</style>
