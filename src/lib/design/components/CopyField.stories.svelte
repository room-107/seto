<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import { expect, waitFor } from 'storybook/test';
	import CopyField from './CopyField.svelte';

	const { Story } = preview.meta({
		title: 'Components/CopyField',
		component: CopyField,
		tags: ['autodocs'],
		args: {
			label: '피드 주소',
			value: 'https://seto-no2.pages.dev/ko/next/feed.xml',
			copyLabel: '복사',
			copiedLabel: '복사됨'
		}
	});
</script>

<Story
	name="Copy"
	play={async ({ canvas, userEvent }) => {
		// 테스트 브라우저는 클립보드 권한이 없어서 복사한 값을 가로채 확인한다.
		let written = '';
		Object.defineProperty(navigator, 'clipboard', {
			configurable: true,
			value: { writeText: async (text: string) => void (written = text) }
		});
		await userEvent.click(canvas.getByRole('button', { name: '복사' }));
		await expect(written).toBe('https://seto-no2.pages.dev/ko/next/feed.xml');
		await expect(canvas.getByRole('status')).toHaveTextContent('복사됨');
		await waitFor(() => expect(canvas.getByRole('button', { name: '복사' })).toBeVisible(), {
			timeout: 3000
		});
	}}
/>
