<!-- 표 첫 열의 로고와 이름, 그 아래 작은 글. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { PackageLogo, type BrandIcon } from 'room-107-design-system';

	type Props = { icon?: BrandIcon; detail: Snippet; children: Snippet };

	let { icon, detail, children }: Props = $props();
</script>

<div class="package">
	<PackageLogo {icon} />
	<div>
		{@render children()}
		<span class="subline">{@render detail()}</span>
	</div>
</div>

<style>
	.package {
		display: flex;
		align-items: center;
		gap: var(--space-3);
	}

	@media (max-width: 760px) {
		.package {
			gap: var(--space-2);
		}
	}
</style>
