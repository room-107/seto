<script lang="ts">
	import 'room-107-design-system/styles.css';
	import favicon from '#lib/assets/favicon.svg';
	import { SITE_VERIFICATIONS } from '#lib/site.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<!-- 구글 검색 결과는 SVG 아이콘을 받지 않아 PNG도 알린다. sizes="any"가 없으면 크롬이 탭에 PNG를 쓴다. -->
	<link rel="icon" type="image/png" sizes="180x180" href="/apple-touch-icon.png" />
	<link rel="icon" type="image/svg+xml" sizes="any" href={favicon} />
	<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
	{#each Object.entries(SITE_VERIFICATIONS) as [name, content] (name)}
		<meta {name} {content} />
	{/each}
</svelte:head>

{@render children()}
