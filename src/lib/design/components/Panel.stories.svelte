<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import Button from './Button.svelte';
	import Panel from './Panel.svelte';

	const { Story } = preview.meta({
		title: 'Components/Panel',
		component: Panel,
		tags: ['autodocs'],
		argTypes: {
			variant: { control: 'inline-radio', options: ['default', 'notice'] },
			tag: { control: 'inline-radio', options: ['section', 'div'] }
		}
	});
</script>

<Story name="Default">
	<h1>버전별 취약점</h1>
	<p class="muted">주요 npm 패키지의 버전마다 어떤 CVE에 걸리는지 확인하세요.</p>
</Story>

<Story name="Notice" args={{ variant: 'notice', tag: 'div' }}>
	<span>
		관련 패키지 3개에 따로 등록된 취약점이 12건 있습니다. 버전 표에는 합치지 않았습니다.
	</span>
	<Button variant="text">관련 패키지 보기</Button>
</Story>

<style>
	p {
		margin: var(--space-1) 0 0;
	}
</style>
