<script lang="ts" module>
	/**
	 * 브랜드 로고. 색(#을 뺀 hex)과 함께, 24×24 경로(path)나 아이콘 묶음 파일 안의 위치(href) 중 하나를 준다.
	 * 많은 로고를 한 화면에 그릴 때는 href로 같은 묶음 파일을 함께 쓴다. 밝은 색 타일이면 darkGlyph로 글리프를 어둡게 한다.
	 */
	export type BrandIcon = { hex: string; darkGlyph?: boolean } & (
		| { path: string; href?: never }
		| { href: string; path?: never }
	);
</script>

<script lang="ts">
	import Logo from './Logo.svelte';

	type Props = {
		/** 없으면 SETO 로고를 보여준다. */
		icon?: BrandIcon;
		size?: 'sm' | 'lg';
	};

	let { icon, size = 'sm' }: Props = $props();
</script>

{#if icon}
	<span
		class={['logo', 'brand', size, { 'dark-glyph': icon.darkGlyph }]}
		style:background="#{icon.hex}"
		aria-hidden="true"
	>
		<svg viewBox="0 0 24 24" fill="currentColor">
			{#if icon.href}<use href={icon.href} />{:else}<path d={icon.path} />{/if}
		</svg>
	</span>
{:else}
	<span class={['logo', 'fallback', size]} aria-hidden="true"><Logo /></span>
{/if}

<style>
	.logo {
		flex: none;
		width: 34px;
		height: 34px;
		border-radius: var(--radius-md);
		display: grid;
		place-items: center;
	}

	/* 바탕과 색이 비슷한 타일도 모양이 보이게 한다. */
	.brand {
		color: var(--color-on-brand);
		box-shadow: var(--shadow-tile);
	}

	.dark-glyph {
		color: var(--color-on-brand-light);
	}

	.fallback {
		background: var(--color-surface-sunken);
	}

	.logo :global(svg) {
		width: 20px;
		height: 20px;
		display: block;
	}

	.lg {
		width: 48px;
		height: 48px;
		border-radius: var(--radius-lg);
	}

	.lg :global(svg) {
		width: 28px;
		height: 28px;
	}

	@media (max-width: 760px) {
		.sm {
			width: 28px;
			height: 28px;
			border-radius: var(--radius-sm);
		}

		.sm :global(svg) {
			width: 17px;
			height: 17px;
		}
	}
</style>
