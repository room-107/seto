<!-- 새 취약점 RSS 피드의 주소와, Slack 채널에 붙여 넣을 명령을 보여준다. -->
<script lang="ts">
	import { Button, CopyField, Dialog, Icon } from '#lib/design/index.ts';
	import { useLocale, useMessages } from '#lib/i18n/index.ts';
	import { feedUrl } from '#lib/site.ts';

	type Props = {
		name: string;
		slug: string;
		/** 피드에 넣지 않는 선택 모듈이나 관련 패키지가 있다. */
		baseOnly: boolean;
	};

	let { name, slug, baseOnly }: Props = $props();

	const m = useMessages();
	const url = $derived(feedUrl(useLocale(), slug));

	let open = $state(false);
</script>

<button
	type="button"
	class="control"
	aria-label={m.feed.subscribe}
	aria-haspopup="dialog"
	onclick={() => (open = true)}
>
	<Icon name="rss" /><span class="label">{m.feed.subscribe}</span>
</button>

<Dialog.Root {open} onclose={() => (open = false)}>
	<Dialog.Header><Dialog.Title>{m.feed.heading(name)}</Dialog.Title></Dialog.Header>
	<Dialog.Content>
		<p>{m.feed.lead} {#if baseOnly}{m.feed.baseOnly}{/if}</p>
		<div class="fields">
			<CopyField
				label={m.feed.address}
				value={url}
				copyLabel={m.feed.copy}
				copiedLabel={m.feed.copied}
			/>
			<CopyField
				label={m.feed.slack}
				value="/feed subscribe {url}"
				copyLabel={m.feed.copy}
				copiedLabel={m.feed.copied}
			/>
		</div>
	</Dialog.Content>
	<Dialog.Footer>
		<Button href={url} external>{m.feed.view}</Button>
	</Dialog.Footer>
</Dialog.Root>

<style>
	button {
		color: var(--color-text-secondary);
	}

	.fields {
		display: grid;
		gap: var(--space-4);
		margin-block: var(--space-5) var(--space-2);
	}

	@media (max-width: 760px) {
		.label {
			display: none;
		}
	}
</style>
