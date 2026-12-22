<!-- 머리 막대의 안내 버튼과 그 모달. 사이트가 하는 일과 한계를 적는다. -->
<script lang="ts">
	import { Button, Dialog, IconButton } from '#lib/design/index.ts';
	import { useMessages } from '#lib/i18n/index.ts';
	import { REPOSITORY_URL } from '#lib/site.ts';

	const m = useMessages();

	let open = $state(false);
</script>

<IconButton label={m.notice.open} icon="megaphone" onclick={() => (open = true)} />

<Dialog.Root {open} onclose={() => (open = false)}>
	<Dialog.Header><Dialog.Title>{m.notice.title}</Dialog.Title></Dialog.Header>
	<Dialog.Content>
		<section>
			<h3>{m.notice.about.heading}</h3>
			<p>{m.notice.about.body}</p>
		</section>
		<section>
			<h3>{m.notice.limits.heading}</h3>
			<ul>
				{#each m.notice.limits.items as item (item.lead)}
					<li><strong>{item.lead}</strong> {item.body}</li>
				{/each}
			</ul>
		</section>
		<section>
			<h3>{m.notice.data.heading}</h3>
			<p>{m.notice.data.body}</p>
		</section>
		<section>
			<h3>{m.notice.contact.heading}</h3>
			<p>
				{m.notice.contact.body}
				<Button variant="text" href={REPOSITORY_URL} external>{m.notice.contact.link}</Button>
			</p>
		</section>
	</Dialog.Content>
</Dialog.Root>

<style>
	section + section {
		margin-top: var(--space-5);
	}

	h3 {
		margin-bottom: var(--space-1-5);
		font-size: var(--font-size-lg);
		font-weight: var(--font-weight-bold);
	}

	p,
	li {
		color: var(--color-text-secondary);
	}

	ul {
		display: grid;
		gap: var(--space-2);
		padding-left: var(--space-4);
		list-style: disc;
	}

	strong {
		font-weight: var(--font-weight-semibold);
		color: var(--color-text);
	}
</style>
