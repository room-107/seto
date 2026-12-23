<script module lang="ts">
	import preview from '#storybook/preview.ts';
	import { expect, waitFor } from 'storybook/test';
	import { formatCvss, formatEpss } from '#lib/format.ts';
	import { cveRows, type CveRow } from '../../docs/fixtures.ts';
	import Button from '../Button.svelte';
	import SeverityBadge from '../SeverityBadge.svelte';
	import TableScroll from '../TableScroll.svelte';
	import { Dialog } from './index.ts';

	const { Story } = preview.meta({
		title: 'Components/Dialog',
		component: Dialog.Root,
		tags: ['autodocs']
	});
</script>

<script lang="ts">
	let open = $state(false);
	let selected = $state<CveRow>();
	let confirming = $state(false);
	let adding = $state(false);
	let added = $state<string[]>([]);

	function close() {
		open = false;
		selected = undefined;
	}
</script>

<Story
	name="Header, content and footer"
	play={async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole('button', { name: /취약점 9건 보기/ }));
		const dialog = canvas.getByRole('dialog', { name: 'next 16.4.0-canary.63' });
		await waitFor(() => expect(dialog).toBeVisible());

		await userEvent.click(canvas.getByRole('button', { name: 'CVE-2026-94482' }));
		const detail = canvas.getByRole('dialog', { name: 'CVE-2026-94482' });
		await expect(detail).toBeVisible();
		await expect(canvas.getByRole('link', { name: 'NVD' })).toBeVisible();
		await expect(detail.getBoundingClientRect().width).toBe(dialog.getBoundingClientRect().width);

		await userEvent.click(canvas.getByRole('button', { name: /목록$/ }));
		await expect(canvas.getByRole('dialog', { name: 'next 16.4.0-canary.63' })).toBeVisible();

		await userEvent.click(canvas.getByRole('button', { name: '닫기' }));
		await waitFor(() => expect(canvas.queryByRole('dialog')).not.toBeInTheDocument());

		// 테스트의 키 입력은 브라우저 기본 동작을 일으키지 않아서, Esc가 내는 cancel 이벤트를 직접 보낸다.
		await userEvent.click(canvas.getByRole('button', { name: /취약점 9건 보기/ }));
		canvas.getByRole('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
		await waitFor(() => expect(canvas.queryByRole('dialog')).not.toBeInTheDocument());
	}}
>
	{#snippet template()}
		<Button onclick={() => (open = true)}>16.4.0-canary.63 취약점 9건 보기</Button>
		<Dialog.Root {open} onclose={close}>
			{#if selected}
				<Dialog.Header
					back={{ label: 'next 16.4.0-canary.63 목록', onclick: () => (selected = undefined) }}
				/>
				<Dialog.Content>
					<Dialog.Title>{selected.id}</Dialog.Title>
					<h3 lang="en">{selected.title}</h3>
					<p>심각도, 점수, 영향 범위가 이 자리에 들어갑니다. 길어지면 이 영역만 스크롤됩니다.</p>
				</Dialog.Content>
				<Dialog.Footer>
					<Button href="https://nvd.nist.gov/vuln/detail/{selected.id}" external>NVD</Button>
				</Dialog.Footer>
			{:else}
				<Dialog.Header>
					<Dialog.Title>next 16.4.0-canary.63</Dialog.Title>
					<p>알려진 취약점 {cveRows.length}건. 권장 버전은 <b>16.4.5</b></p>
				</Dialog.Header>
				<Dialog.Content flush>
					<TableScroll variant="dialog" label="취약점 목록">
						<thead>
							<tr>
								<th>CVE</th>
								<th class="severity">심각도</th>
								<th class="num score">CVSS</th>
								<th class="num score">EPSS</th>
							</tr>
						</thead>
						<tbody>
							{#each cveRows as cve (cve.id)}
								<tr class="clickable" onclick={() => (selected = cve)}>
									<td>
										<button type="button" class="row-action">{cve.id}</button>
										<div class="title" lang="en">{cve.title}</div>
									</td>
									<td class="severity"><SeverityBadge level={cve.severity} /></td>
									<td class="num strong">
										{#if cve.cvss === undefined}<span class="faint">-</span
											>{:else}{formatCvss(cve.cvss)}{/if}
									</td>
									<td class="num strong">
										{#if cve.epss === undefined}<span class="faint">-</span
											>{:else}{formatEpss(cve.epss, '0.1% 미만')}{/if}
									</td>
								</tr>
							{/each}
						</tbody>
					</TableScroll>
				</Dialog.Content>
			{/if}
		</Dialog.Root>
	{/snippet}
</Story>

<Story
	name="Header and footer only"
	play={async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole('button', { name: '필터 지우기' }));
		await waitFor(() => expect(canvas.getByRole('dialog', { name: '필터를 지울까요?' })).toBeVisible());
		await userEvent.click(canvas.getByRole('button', { name: '취소' }));
		await waitFor(() => expect(canvas.queryByRole('dialog')).not.toBeInTheDocument());
	}}
>
	{#snippet template()}
		<Button onclick={() => (confirming = true)}>필터 지우기</Button>
		<Dialog.Root open={confirming} onclose={() => (confirming = false)}>
			<Dialog.Header>
				<Dialog.Title>필터를 지울까요?</Dialog.Title>
				<p>검색어와 선택한 조건이 모두 사라집니다.</p>
			</Dialog.Header>
			<Dialog.Footer>
				<Button onclick={() => (confirming = false)}>지우기</Button>
				<Button variant="text" onclick={() => (confirming = false)}>취소</Button>
			</Dialog.Footer>
		</Dialog.Root>
	{/snippet}
</Story>

<Story
	name="Narrow with a fixed height"
	play={async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByRole('button', { name: '스택 추가' }));
		const dialog = canvas.getByRole('dialog', { name: '스택 추가' });
		await waitFor(() => expect(dialog).toBeVisible());
		await expect(dialog.getBoundingClientRect().width).toBeLessThanOrEqual(540);
		const height = dialog.getBoundingClientRect().height;
		await userEvent.click(canvas.getByRole('button', { name: '추가' }));
		await expect(dialog.getBoundingClientRect().height).toBe(height);
		await userEvent.click(canvas.getByRole('button', { name: '취소' }));
		await waitFor(() => expect(canvas.queryByRole('dialog')).not.toBeInTheDocument());
	}}
>
	{#snippet template()}
		<Button onclick={() => (adding = true)}>스택 추가</Button>
		<Dialog.Root open={adding} narrow tall onclose={() => (adding = false)}>
			<Dialog.Header><Dialog.Title>스택 추가</Dialog.Title></Dialog.Header>
			<Dialog.Content>
				{#each added as version (version)}<p>PostgreSQL {version}</p>{/each}
			</Dialog.Content>
			<Dialog.Footer end>
				<Button onclick={() => (adding = false)}>취소</Button>
				<Button variant="primary" onclick={() => added.push(`16.${added.length + 1}`)}>추가</Button>
			</Dialog.Footer>
		</Dialog.Root>
	{/snippet}
</Story>

<style>
	.score {
		width: 112px;
	}

	.severity {
		width: 128px;
	}

	.title {
		color: var(--color-text-muted);
		font-size: var(--font-size-md);
		margin-top: var(--space-0-5);
		word-break: normal;
		overflow: hidden;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
	}

	@media (max-width: 760px) {
		.score {
			width: 74px;
		}

		.severity {
			display: none;
		}
	}
</style>
