<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import { expect } from 'storybook/test';
	import Button from './Button.svelte';
	import MultiSelect from './MultiSelect.svelte';
	import Panel from './Panel.svelte';
	import SearchField from './SearchField.svelte';
	import Select from './Select.svelte';
	import Toolbar from './Toolbar.svelte';

	const { Story } = preview.meta({
		title: 'Components/Toolbar',
		component: Toolbar,
		tags: ['autodocs'],
		args: { title: '버전', count: 11 }
	});
</script>

<Story name="Title only">
	{#snippet template(args)}
		<Panel><Toolbar title={args.title} count={args.count} /></Panel>
	{/snippet}
</Story>

<Story
	name="One button stays beside the title"
	args={{ title: '패키지', count: 910 }}
	play={async ({ canvas }) => {
		const title = canvas.getByRole('heading', { name: /패키지/ }).getBoundingClientRect();
		const button = canvas.getByRole('link', { name: '내 스택 점검' }).getBoundingClientRect();
		await expect(button.top).toBeLessThan(title.bottom);
	}}
>
	{#snippet template(args)}
		<div class="phone">
			<Panel>
				<Toolbar title={args.title} count={args.count} inline>
					<Button href="#check">내 스택 점검</Button>
				</Toolbar>
			</Panel>
		</div>
	{/snippet}
</Story>

<Story name="With controls">
	{#snippet template(args)}
		<Panel>
			<Toolbar title={args.title} count={args.count}>
				<SearchField label="버전 또는 CVE 번호" value="" oninput={() => {}} />
				<Select
					label="메이저 버전"
					options={[
						{ value: '', label: '모든 메이저' },
						{ value: '16', label: '16.x' }
					]}
					value=""
					onchange={() => {}}
				/>
				<MultiSelect
					label="표시"
					options={[
						{ value: 'pre', label: '프리릴리스' },
						{ value: 'eol', label: '지원 종료' }
					]}
					values={['eol']}
					align="end"
					onchange={() => {}}
				/>
			</Toolbar>
		</Panel>
	{/snippet}
</Story>

<style>
	.phone {
		max-width: 390px;
	}
</style>
