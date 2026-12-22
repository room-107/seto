<script lang="ts">
	import type { Snippet } from 'svelte';

	type Props = {
		checked: boolean;
		onchange: (checked: boolean) => void;
		children: Snippet;
	};

	let { checked, onchange, children }: Props = $props();
</script>

<label class="control">
	<input type="checkbox" {checked} onchange={(event) => onchange(event.currentTarget.checked)} />
	{@render children()}
</label>

<style>
	input {
		width: 16px;
		height: 16px;
		accent-color: var(--color-accent);
	}
</style>
