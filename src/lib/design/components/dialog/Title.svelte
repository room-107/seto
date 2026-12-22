<!-- 모달의 이름이 되는 제목. Header나 Content 어디에 두어도 된다. -->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { getDialog } from './context.ts';

	type Props = { children: Snippet };

	let { children }: Props = $props();

	const dialog = getDialog();
</script>

<h2 id={dialog.titleId}>{@render children()}</h2>
