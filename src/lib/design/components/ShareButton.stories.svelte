<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import { expect, waitFor } from 'storybook/test';
	import ShareButton from './ShareButton.svelte';

	const { Story } = preview.meta({
		title: 'Components/ShareButton',
		component: ShareButton,
		tags: ['autodocs'],
		args: {
			label: '공유',
			copiedLabel: '링크를 복사했습니다.',
			title: 'next 버전별 취약점 · SETO',
			url: () => 'https://seto-no2.pages.dev/ko/next?status=affected'
		}
	});
</script>

<Story
	name="Copy link"
	play={async ({ canvas, userEvent }) => {
		// 테스트 브라우저는 클립보드 권한이 없어서 복사한 값을 가로채 확인한다.
		let written = '';
		Object.defineProperty(navigator, 'clipboard', {
			configurable: true,
			value: { writeText: async (text: string) => void (written = text) }
		});
		await userEvent.click(canvas.getByRole('button', { name: '공유' }));
		await expect(written).toBe('https://seto-no2.pages.dev/ko/next?status=affected');
		await expect(canvas.getByRole('status')).toHaveTextContent('링크를 복사했습니다.');
		await waitFor(() => expect(canvas.getByRole('status')).toBeEmptyDOMElement(), {
			timeout: 3000
		});
	}}
/>
