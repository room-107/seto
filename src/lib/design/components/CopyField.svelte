<!-- 복사해서 다른 곳에 붙여 넣을 글. 글을 직접 고를 수도 있고, 복사하면 버튼의 말이 잠깐 바뀐다. -->
<script lang="ts">
	type Props = {
		label: string;
		value: string;
		copyLabel: string;
		/** 복사한 뒤 잠깐 버튼에 적는 말. */
		copiedLabel: string;
	};

	let { label, value, copyLabel, copiedLabel }: Props = $props();

	const id = $props.id();
	const NOTICE_MS = 2000;

	let copied = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;

	async function copy() {
		await navigator.clipboard.writeText(value);
		copied = true;
		clearTimeout(timer);
		timer = setTimeout(() => (copied = false), NOTICE_MS);
	}
</script>

<div>
	<label for={id}>{label}</label>
	<div class="row">
		<input {id} readonly {value} onfocus={(event) => event.currentTarget.select()} />
		<button type="button" class="control" aria-describedby={id} onclick={copy}>
			{copied ? copiedLabel : copyLabel}
		</button>
		<span class="sr-only" role="status">{copied ? copiedLabel : ''}</span>
	</div>
</div>

<style>
	label {
		display: block;
		margin-bottom: var(--space-1);
		font-size: var(--font-size-sm);
		font-weight: var(--font-weight-semibold);
		color: var(--color-text-muted);
	}

	.row {
		position: relative;
		display: flex;
		gap: var(--space-2);
	}

	input {
		flex: 1;
		min-width: 0;
		height: var(--size-control);
		border: 0;
		border-radius: var(--radius-md);
		padding: 0 var(--space-3);
		background: var(--color-surface-sunken);
		box-shadow: var(--shadow-field);
		font-size: var(--font-size-input);
		color: var(--color-text);
		text-overflow: ellipsis;
	}

	input:focus {
		outline: 2px solid var(--color-accent);
		outline-offset: 0;
	}

	button {
		flex: none;
	}
</style>
