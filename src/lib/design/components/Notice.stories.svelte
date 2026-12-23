<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import { expect, waitFor } from 'storybook/test';
	import Button from './Button.svelte';
	import Notice from './Notice.svelte';

	const { Story } = preview.meta({
		title: 'Components/Notice',
		component: Notice,
		tags: ['autodocs']
	});
</script>

<script lang="ts">
	let notice = $state<Notice>();
</script>

<Story
	name="Shown for a moment"
	play={async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole('button', { name: '링크 복사' }));
		const status = canvas.getByRole('status');
		await expect(status).toHaveTextContent('링크를 복사했습니다.');
		await waitFor(() => expect(status).toBeEmptyDOMElement(), { timeout: 3000 });
	}}
>
	{#snippet template()}
		<Button onclick={() => notice?.show('링크를 복사했습니다.')}>링크 복사</Button>
		<Notice bind:this={notice} />
	{/snippet}
</Story>
