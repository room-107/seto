<script lang="ts">
	import { browser } from '$app/env';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import emptySearch from '#lib/assets/empty-search.png';
	import {
		Button,
		EmptyState,
		PackageLogo,
		Panel,
		SearchField,
		Select,
		SortHeader,
		TableScroll,
		Toolbar,
		type SelectOption
	} from '#lib/design/index.ts';
	import { useLocale, useMessages } from '#lib/i18n/index.ts';
	import {
		LANGUAGES,
		LANGUAGE_IDS,
		ROLE_IDS,
		type LanguageId,
		type RoleId
	} from '#lib/roles.ts';
	import type { IdIndex } from '#lib/data/types.ts';
	import {
		findPackages,
		languageOfPackage,
		nameParts,
		sortPackages,
		type PackageMatch
	} from '#lib/view/packages.ts';
	import { isIdSearch } from '#lib/view/versions.ts';
	import {
		nextHomeSort,
		patchSearch,
		readHomeQuery,
		type HomeSortKey,
		type QueryPatch
	} from '#lib/view/query.ts';
	import { SITE_ORIGIN } from '#lib/site.ts';
	import Seo from '#lib/views/Seo.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const m = useMessages();
	const lang = useLocale();

	const NO_PARAMS = new URLSearchParams();
	const MAX_MATCHED_IDS = 2;

	const query = $derived(readHomeQuery(browser ? page.url.searchParams : NO_PARAMS));

	/** 취약점 번호 목록. 번호처럼 보이는 검색어가 처음 들어올 때 한 번 받는다. */
	let idIndex = $state.raw<IdIndex>();
	let idIndexRequested = false;

	function needIdIndex(q: string) {
		if (idIndexRequested || !isIdSearch(q.trim())) return;
		idIndexRequested = true;
		void fetch(resolve('/ids.json'))
			.then((response) => response.json() as Promise<IdIndex>)
			.then((index) => (idIndex = index));
	}

	// 번호 검색이 든 주소로 바로 들어온 경우.
	if (browser) needIdIndex(page.url.searchParams.get('q') ?? '');

	const matches = $derived(sortPackages(findPackages(data.packages, query, idIndex), query.sort));
	// 등록된 패키지가 있는 값만 고를 수 있게 한다.
	const roleOptions = $derived<SelectOption<RoleId | ''>[]>([
		{ value: '', label: m.home.allRoles },
		...ROLE_IDS.filter((id) => data.packages.some((summary) => summary.role === id)).map((id) => ({
			value: id,
			label: m.roles[id]
		}))
	]);
	const languageOptions = $derived<SelectOption<LanguageId | ''>[]>([
		{ value: '', label: m.home.allLanguages },
		...LANGUAGE_IDS.filter((id) =>
			data.packages.some((summary) => languageOfPackage(summary) === id)
		).map((id) => ({ value: id, label: LANGUAGES[id] }))
	]);

	function patch(change: QueryPatch) {
		void goto(`${page.url.pathname}${patchSearch(page.url.searchParams, change)}`, {
			replace: true,
			reset: false
		});
	}

	function packageHref({ summary, matchedIds }: PackageMatch) {
		const path = resolve('/[lang=lang]/[...slug]', { lang, slug: summary.slug });
		return matchedIds.length ? `${path}?q=${encodeURIComponent(query.q.trim())}` : path;
	}
</script>

<Seo
	title={m.site.title}
	description={m.site.description}
	structured={{
		'@type': 'WebSite',
		name: 'SETO',
		url: `${SITE_ORIGIN}/${lang}`,
		inLanguage: lang,
		description: m.site.description,
		potentialAction: {
			'@type': 'SearchAction',
			target: `${SITE_ORIGIN}/${lang}?q={search_term_string}`,
			'query-input': 'required name=search_term_string'
		}
	}}
/>

{#snippet content()}
	<main class="container fill">
		<Panel>
			<h1>{m.home.heading}</h1>
			<p class="lead">{m.home.lead}</p>
			<div class="filters">
				<SearchField
					grow
					label={m.home.search}
					value={query.q}
					oninput={(q) => {
						needIdIndex(q);
						patch({ q });
					}}
				/>
				<Select
					label={m.home.role}
					options={roleOptions}
					value={query.role ?? ''}
					onchange={(role) => patch({ role })}
				/>
				<Select
					label={m.home.language}
					options={languageOptions}
					value={query.lang ?? ''}
					onchange={(language) => patch({ lang: language })}
				/>
			</div>
		</Panel>

		<Panel fill>
			<Toolbar title={m.home.packages} count={matches.length} inline>
				<Button href={resolve('/[lang=lang]/check', { lang })}>{m.check.open}</Button>
			</Toolbar>
			{#if matches.length}
				<TableScroll label={m.home.tableLabel} fit>
					<thead>
						<tr>
							{@render sortable('name', m.home.columns.package, 'key')}
							<th>{m.home.columns.latest}</th>
							{@render sortable('released', m.home.columns.released)}
							{@render sortable('published', m.home.columns.recentDate)}
							<th>{m.home.columns.recent}</th>
							{@render sortable('total', m.home.columns.total, 'num')}
							{@render sortable('status', m.home.columns.status)}
						</tr>
					</thead>
					<tbody>
						{#each matches as match (`${match.summary.ecosystem}/${match.summary.slug}`)}
							{@render line(match)}
						{/each}
					</tbody>
				</TableScroll>
			{:else}
				<EmptyState message={m.home.empty} image={emptySearch}>
					<Button variant="text" onclick={() => patch({ q: '', role: '', lang: '' })}>
						{m.common.reset}
					</Button>
				</EmptyState>
			{/if}
		</Panel>
	</main>
{/snippet}

{#snippet sortable(key: HomeSortKey, label: string, className?: string)}
	<SortHeader
		class={className}
		{label}
		direction={query.sort?.key === key ? query.sort.direction : undefined}
		onsort={() => patch({ sort: nextHomeSort(query.sort, key) })}
	/>
{/snippet}

{#snippet language(id: LanguageId | undefined)}
	{#if id}<span class="language">{' · '}{LANGUAGES[id]}</span>{/if}
{/snippet}

{#snippet name(text: string)}
	{#each nameParts(text) as part (part.at)}{#if part.at}<wbr />{/if}{part.text}{/each}
{/snippet}

{#snippet version(text: string)}
	{const at = $derived(text.indexOf('+'))}
	{#if at > 0}{text.slice(0, at)}<wbr />{text.slice(at)}{:else}{text}{/if}
{/snippet}

{#snippet line(match: PackageMatch)}
	<tr>
		<td class="key">
			<div class="package">
				<PackageLogo icon={match.summary.icon ? data.icons[match.summary.icon] : undefined} />
				<div>
					<a href={packageHref(match)}>{@render name(match.summary.name)}</a>
					<span class="subline">
						{#if match.matchedIds.length}
							{match.matchedIds.slice(0, MAX_MATCHED_IDS).join(', ')}
							{#if match.matchedIds.length > MAX_MATCHED_IDS}
								{m.home.moreIds(match.matchedIds.length - MAX_MATCHED_IDS)}
							{/if}
						{:else}
							{m.roles[match.summary.role]}{@render language(languageOfPackage(match.summary))}
						{/if}
					</span>
				</div>
			</div>
		</td>
		<td class="strong"><span class="latest">{@render version(match.summary.latest)}</span></td>
		<td>{match.summary.latestReleased}</td>
		<td>{match.summary.recent?.published ?? '-'}</td>
		<td>{match.summary.recent?.id ?? '-'}</td>
		<td class="num">{match.summary.total}</td>
		<td>
			{#if match.summary.latestCount}
				<span class="strong">{m.home.latestAffected}</span>
			{:else}
				<span class="muted">{m.common.noKnown}</span>
			{/if}
		</td>
	</tr>
{/snippet}

<!-- 미리 만든 화면은 필터 없는 목록이다. 브라우저에서는 주소의 필터를 반영해 다시 그린다. -->
{#if browser}
	{@render content()}
{:else}
	{@render content()}
{/if}

<style>
	.lead {
		margin-top: var(--space-1);
		color: var(--color-text-muted);
	}

	.filters {
		margin-top: var(--space-5);
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2-5);
		align-items: center;
	}

	.package {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	/* 1280px에서 모든 열이 보이게 긴 버전은 줄을 바꾼다. */
	@media (min-width: 761px) {
		.package {
			min-width: 240px;
			padding-block: var(--space-2);
		}

		.latest {
			display: inline-block;
			width: 130px;
			white-space: normal;
			overflow-wrap: anywhere;
		}
	}

	@media (max-width: 760px) {
		/* 이름이 한 줄에 들어가지 않으면 첫 열이 넓어진다. */
		wbr {
			display: none;
		}

		.package {
			gap: 9px;
		}

		/* 좁은 화면의 첫 열에는 두 줄이 들어가지 않는다. */
		.language {
			display: none;
		}
	}
</style>
