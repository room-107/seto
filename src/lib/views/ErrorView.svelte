<!-- 없는 주소나 실패한 화면의 안내. 없는 주소(404)에는 움직이는 그림을 같이 보여준다. -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import notFoundAnimated from '#lib/assets/not-found.gif';
	import notFoundStill from '#lib/assets/not-found.png';
	import { Button } from '#lib/design/index.ts';
	import { useLocale, useMessages } from '#lib/i18n/index.ts';

	type Props = { status: number };

	let { status }: Props = $props();

	const m = useMessages();
	const lang = useLocale();
	const missing = $derived(status === 404);
	const text = $derived(missing ? m.error.notFound : m.error.failed);
</script>

<svelte:head>
	<title>{text.title} · SETO</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main>
	<div class="box">
		{#if missing}
			<!-- 움직임을 줄이도록 설정한 사람에게는 멈춘 그림을 보여준다. -->
			<picture>
				<source srcset={notFoundStill} media="(prefers-reduced-motion: reduce)" />
				<img src={notFoundAnimated} alt="404" width="640" height="320" />
			</picture>
		{:else}
			<p class="status">{status}</p>
		{/if}
		<h1>{text.title}</h1>
		<p class="message">{text.message}</p>
		<Button href={resolve('/[lang=lang]', { lang })}>{m.error.home}</Button>
	</div>
</main>

<style>
	/* 머리 막대와 푸터의 높이와 상관없이 화면 한가운데에 둔다. 화면 전체를 덮되 안내 상자만 눌린다. */
	main {
		position: fixed;
		inset: 0;
		display: grid;
		place-items: center;
		padding-inline: var(--gutter);
		pointer-events: none;
	}

	.box {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		pointer-events: auto;
	}

	/* 그림 위아래의 빈 여백은 잘라 내고 가운데만 보여준다. */
	img {
		display: block;
		width: min(440px, 96vw);
		height: auto;
		aspect-ratio: 640 / 185;
		object-fit: cover;
		object-position: center 44%;
	}

	.status {
		font-size: var(--font-size-4xl);
		font-weight: var(--font-weight-bold);
	}

	h1 {
		margin-top: var(--space-5);
		font-size: var(--font-size-h1);
	}

	.message {
		margin-block: var(--space-2) var(--space-6);
		color: var(--color-text-muted);
	}

	/* 아주 낮은 화면에서는 머리 막대, 푸터와 겹치므로 위에서부터 차례로 놓는다. */
	@media (max-height: 480px) {
		main {
			position: static;
			padding-block: var(--space-8);
		}
	}
</style>
