<script lang="ts" module>
	const ICONS = {
		search: {
			size: 16,
			stroke: 1.6,
			paths: ['M2.4 7a4.6 4.6 0 1 0 9.2 0a4.6 4.6 0 1 0-9.2 0', 'm10.5 10.5 3 3']
		},
		chevronRight: { size: 16, stroke: 1.6, paths: ['m6 3.5 4.5 4.5L6 12.5'] },
		chevronLeft: { size: 18, stroke: 1.7, paths: ['M11 4 6 9l5 5'] },
		chevronDown: { size: 12, stroke: 1.4, paths: ['m3.5 5 2.5 2.5L8.5 5'] },
		arrowRight: { size: 16, stroke: 1.6, paths: ['M3 8h10', 'm9 4 4 4-4 4'] },
		caret: { size: 16, stroke: 1.6, paths: ['m4 6 4 4 4-4'] },
		check: { size: 16, stroke: 1.8, paths: ['m3.5 8.5 3 3 6-6.5'] },
		compare: {
			size: 16,
			stroke: 1.6,
			paths: ['M3 5.25h10', 'm10.5 2.75 2.5 2.5-2.5 2.5', 'M13 10.75H3', 'm5.5 8.25-2.5 2.5 2.5 2.5']
		},
		globe: {
			size: 16,
			stroke: 1.5,
			paths: [
				'M1.75 8a6.25 6.25 0 1 0 12.5 0a6.25 6.25 0 1 0-12.5 0',
				'M1.75 8h12.5',
				'M8 1.75c1.7 1.75 2.5 3.83 2.5 6.25S9.7 12.5 8 14.25C6.3 12.5 5.5 10.42 5.5 8S6.3 3.5 8 1.75'
			]
		},
		info: {
			size: 14,
			stroke: 1.4,
			paths: ['M1.75 7a5.25 5.25 0 1 0 10.5 0a5.25 5.25 0 1 0-10.5 0', 'M7 6.5v3.25', 'M7 4.4v.01']
		},
		layers: {
			size: 16,
			stroke: 1.5,
			paths: ['m8 2.25 5.75 3L8 8.25l-5.75-3L8 2.25Z', 'm2.25 8 5.75 3 5.75-3', 'm2.25 10.75 5.75 3 5.75-3']
		},
		list: { size: 16, stroke: 1.6, paths: ['M6 4h7.5', 'M6 8h7.5', 'M6 12h7.5', 'M2.75 4v.01', 'M2.75 8v.01', 'M2.75 12v.01'] },
		megaphone: {
			size: 16,
			stroke: 1.5,
			paths: ['M2.25 6.25v3.5h2.25l4.75 3V3.25l-4.75 3H2.25Z', 'M11.75 6a2.75 2.75 0 0 1 0 4']
		},
		moon: { size: 16, stroke: 1.5, paths: ['M13.75 9.4A6 6 0 1 1 6.6 2.25a4.75 4.75 0 0 0 7.15 7.15Z'] },
		rss: {
			size: 16,
			stroke: 1.6,
			paths: ['M3 12.9v.1', 'M3 8.25A4.75 4.75 0 0 1 7.75 13', 'M3 3.5a9.5 9.5 0 0 1 9.5 9.5']
		},
		share: {
			size: 16,
			stroke: 1.6,
			paths: ['M8 2.5v7.5', 'm5 5 3-3 3 3', 'M3.5 8.5v4a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1v-4']
		},
		close: { size: 20, stroke: 1.7, paths: ['m5 5 10 10M15 5 5 15'] },
		sort: {
			size: 12,
			stroke: 1.4,
			paths: ['m3.5 7.5 2.5 2.5 2.5-2.5', 'm3.5 4.5 2.5-2.5 2.5 2.5']
		},
		sortAscending: { size: 12, stroke: 1.4, paths: ['m3.5 4.5 2.5-2.5 2.5 2.5'] },
		sortDescending: { size: 12, stroke: 1.4, paths: ['m3.5 7.5 2.5 2.5 2.5-2.5'] }
	} as const;

	export type IconName = keyof typeof ICONS;

	export const ICON_NAMES = Object.keys(ICONS) as IconName[];
</script>

<script lang="ts">
	type Props = { name: IconName };

	let { name }: Props = $props();

	const icon = $derived(ICONS[name]);
</script>

<svg
	width={icon.size}
	height={icon.size}
	viewBox="0 0 {icon.size} {icon.size}"
	fill="none"
	stroke="currentColor"
	stroke-width={icon.stroke}
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#each icon.paths as d (d)}
		<path {d} />
	{/each}
</svg>

<style>
	svg {
		flex: none;
	}
</style>
