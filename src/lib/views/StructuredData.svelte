<!-- 구조화 데이터(schema.org). 검색 결과에 사이트 이름과 위치를 알린다. -->
<script lang="ts">
	let { data }: { data: Record<string, unknown> } = $props();

	// 글 안에 닫는 script 태그가 있어도 태그가 끊기지 않게 꺾쇠를 바꿔 적는다.
	const json = $derived(
		JSON.stringify({ '@context': 'https://schema.org', ...data }).replaceAll('<', '\\u003c')
	);
</script>

<svelte:head>
	<!-- eslint-disable-next-line svelte/no-at-html-tags (직접 만든 JSON이고 꺾쇠를 바꿔 적었다) -->
	{@html `<script type="application/ld+json">${json}</script>`}
</svelte:head>
