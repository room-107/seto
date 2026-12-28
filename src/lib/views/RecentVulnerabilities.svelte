<!--
	최근 공개된 취약점. 버전 표와 달리 미리 만든 HTML에도 들어가 패키지마다 다른 내용이 된다.
	크롤러가 쿼리 주소를 따라가지 않게 번호는 링크가 아니라 버튼이다.
-->
<script lang="ts">
	import { Button, Panel, SectionTitle, SeverityBadge } from 'room-107-design-system';
	import { useMessages } from '#lib/i18n/index.ts';
	import type { RecentVulnerability } from '#lib/view/recent.ts';

	type Props = {
		recent: RecentVulnerability[];
		/** 목록이 기본 구성의 취약점만 담는다고 밝힌다. */
		baseOnly: boolean;
		onopen: (id: string) => void;
	};

	let { recent, baseOnly, onopen }: Props = $props();

	const m = useMessages();

	const notes = $derived(
		[
			baseOnly && m.package.scope.base,
			recent.some(({ translated }) => translated) && m.dialog.translation.note
		].filter(Boolean)
	);
</script>

<Panel>
	<SectionTitle title={m.package.recent} />
	{#if notes.length}
		<p class="notes">{notes.join(' · ')}</p>
	{/if}
	<ul>
		{#each recent as vulnerability (vulnerability.id)}
			<li>
				<div class="facts">
					<Button variant="text" onclick={() => onopen(vulnerability.id)}>{vulnerability.id}</Button>
					<SeverityBadge level={vulnerability.severity} />
					<span>{vulnerability.published || '-'}</span>
				</div>
				<p lang={vulnerability.translated ? undefined : 'en'}>{vulnerability.title}</p>
			</li>
		{/each}
	</ul>
</Panel>

<style>
	.notes {
		margin-top: var(--space-1);
		color: var(--color-text-muted);
	}

	ul {
		display: grid;
		gap: var(--space-4);
		margin-top: var(--space-4);
		overflow-wrap: anywhere;
	}

	.facts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-3);
		color: var(--color-text-muted);
	}

	li p {
		margin-top: var(--space-1);
		color: var(--color-text-secondary);
	}
</style>
