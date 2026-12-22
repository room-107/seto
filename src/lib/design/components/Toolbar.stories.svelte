<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import Checkbox from './Checkbox.svelte';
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
				<Checkbox checked={false} onchange={() => {}}>프리릴리스</Checkbox>
			</Toolbar>
		</Panel>
	{/snippet}
</Story>
