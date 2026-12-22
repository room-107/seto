<!-- 내용을 불러오는 동안 자리를 잡아 두는 회색 막대. 움직임을 줄이는 설정이면 깜빡이지 않는다. -->
<script lang="ts">
	type Props = { width?: string; height?: string };

	let { width = '100%', height = '14px' }: Props = $props();
</script>

<span class="skeleton" style:width style:height aria-hidden="true"></span>

<style>
	.skeleton {
		display: block;
		border-radius: var(--radius-xs);
		background: var(--color-surface-sunken);
	}

	@media (prefers-reduced-motion: no-preference) {
		.skeleton {
			background: linear-gradient(
					90deg,
					var(--color-surface-sunken) 0%,
					var(--color-border) 50%,
					var(--color-surface-sunken) 100%
				)
				0 0 / 200% 100%;
			animation: shimmer 1.4s ease-in-out infinite;
		}

		@keyframes shimmer {
			from {
				background-position: 100% 0;
			}
			to {
				background-position: -100% 0;
			}
		}
	}
</style>
