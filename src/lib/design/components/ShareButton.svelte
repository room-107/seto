<!--
	지금 주소를 나누는 버튼. 휴대폰처럼 손가락으로 쓰는 기기에서는 기기의 공유 창을 열고,
	그 밖에서는 주소를 복사한 뒤 잠깐 알려준다.
-->
<script lang="ts">
	import Icon from './Icon.svelte';
	import Notice from './Notice.svelte';

	type Props = {
		label: string;
		/** 복사했을 때 잠깐 보여주는 말. */
		copiedLabel: string;
		/** 공유 창에 넘길 제목. */
		title?: string;
		/** 나눌 주소. 없으면 지금 주소다. */
		url?: () => string;
		/** 좁은 화면에서 글자를 숨기고 아이콘만 둔다. */
		compact?: boolean;
	};

	let { label, copiedLabel, title, url = () => location.href, compact = false }: Props = $props();

	let notice = $state<Notice>();

	async function share() {
		const target = url();
		const touch = matchMedia('(pointer: coarse)').matches;
		if (touch && navigator.share) {
			try {
				await navigator.share({ title, url: target });
				return;
			} catch (error) {
				// 사용자가 공유 창을 닫으면 아무것도 하지 않는다.
				if (error instanceof DOMException && error.name === 'AbortError') return;
			}
		}
		await navigator.clipboard.writeText(target);
		notice?.show(copiedLabel);
	}
</script>

<button type="button" class="control" aria-label={compact ? label : undefined} onclick={share}>
	<Icon name="share" />
	<span class={{ compact }}>{label}</span>
</button>
<Notice bind:this={notice} />

<style>
	button {
		color: var(--color-text-secondary);
	}

	@media (max-width: 760px) {
		.compact {
			display: none;
		}
	}
</style>
