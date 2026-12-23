<script lang="ts">
	type Props = { size?: number };

	let { size = 24 }: Props = $props();
</script>

<svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
	<path class="top" d="M32 4 52 16 32 28 12 16Z" />
	<path class="sides" d="M4 20 28 32V60L4 48ZM36 32 60 20V48L36 60Z" />
</svg>

<style>
	svg {
		flex: none;
		display: block;
	}

	.top {
		fill: var(--color-brand);
	}

	.sides {
		fill: var(--color-logo-sides);
	}
</style>
