<!-- 파일을 상자에 넣는 그림. 상자는 로고와 같은 도형이다. over면 카드가 떠오른다. -->
<script lang="ts">
	type Props = { over?: boolean };

	let { over = false }: Props = $props();

	const id = $props.id();
</script>

<svg class={['art', { over }]} viewBox="0 0 560 392" width="280" height="196" aria-hidden="true">
	<mask id="{id}-ring" maskUnits="userSpaceOnUse" x="0" y="-20" width="560" height="412">
		<path fill="white" d="M0-20h560v412H0z" />
		<circle cx="347" cy="67" r="43" fill="black" />
	</mask>
	<g transform="translate(152 126) scale(4)">
		<path class="top" d="M32 4 52 16 32 28 12 16Z" />
		<path class="ink" d="M4 20 28 32V60L4 48ZM36 32 60 20V48L36 60Z" />
	</g>
	<g class="card ink">
		<g mask="url(#{id}-ring)">
			<g class="outline" transform="translate(276 88) rotate(-7.5)">
				<rect x="-66" y="-46" width="132" height="92" rx="10" />
				<path
					d="M-26-24C-34-24-36-20-36-14V-7C-36-2-39 0-43 0-39 0-36 2-36 7V14C-36 20-34 24-26 24M-2-24C6-24 8-20 8-14V-7C8-2 11 0 15 0 11 0 8 2 8 7V14C8 20 6 24-2 24"
				/>
			</g>
		</g>
		<circle cx="347" cy="67" r="37" />
		<path class="arrow" d="M347 82V53M334 66l13-13 13 13" />
	</g>
</svg>

<style>
	.art {
		width: min(280px, 70%);
		height: auto;
		margin-bottom: var(--space-4);
	}

	.top {
		fill: var(--color-highlight);
	}

	.ink {
		fill: var(--color-logo-sides);
	}

	.outline,
	.arrow {
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.outline {
		stroke: var(--color-logo-sides);
		stroke-width: 7;
	}

	.outline rect {
		fill: var(--color-surface);
	}

	.outline path,
	.arrow {
		fill: none;
	}

	.arrow {
		stroke: var(--color-surface);
		stroke-width: 5;
	}

	.card {
		transition: transform var(--motion-enter);
	}

	.over .card {
		transform: translateY(-10px);
	}

	@media (max-height: 860px) and (min-width: 761px) {
		.art {
			width: 220px;
			margin-bottom: var(--space-2);
		}
	}

	@media (min-height: 1000px) and (min-width: 761px) {
		.art {
			width: 340px;
			margin-bottom: var(--space-5);
		}
	}

	@media (max-width: 760px) {
		.art {
			width: min(260px, 76%);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.card {
			transition: none;
		}
	}
</style>
