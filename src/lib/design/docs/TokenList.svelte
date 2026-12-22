<!-- 스토리 전용. tokens.css를 읽어 그대로 보여주므로 토큰을 고치면 문서도 바뀐다. -->
<script lang="ts" module>
	import css from '../tokens.css?raw';

	export type TokenKind = 'color' | 'font' | 'space' | 'radius' | 'shadow' | 'layout';

	type Token = { name: string; value: string; narrow?: string; kind: TokenKind };

	const KIND_BY_PREFIX: [string, TokenKind][] = [
		['--color-', 'color'],
		['--font-', 'font'],
		['--line-height-', 'font'],
		['--space-', 'space'],
		['--radius-', 'radius'],
		['--shadow-', 'shadow']
	];

	function declarations(block: string): [string, string][] {
		return [...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((match) => [
			match[1],
			match[2].replace(/\s+/g, ' ').trim()
		]);
	}

	// 처음 나오는 :root 블록이 기본값이고, 미디어 쿼리 안의 값이 좁은 화면용이다.
	const wide = /:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
	const narrow = css.split('@media')[1] ?? '';
	const narrowValues = new Map(declarations(narrow));

	const TOKENS: Token[] = declarations(wide).map(([name, value]) => ({
		name,
		value,
		narrow: narrowValues.get(name),
		kind: KIND_BY_PREFIX.find(([prefix]) => name.startsWith(prefix))?.[1] ?? 'layout'
	}));
</script>

<script lang="ts">
	type Props = { kind: TokenKind };

	let { kind }: Props = $props();

	const tokens = $derived(TOKENS.filter((token) => token.kind === kind));
	const hasNarrow = $derived(tokens.some((token) => token.narrow));
</script>

<table>
	<thead>
		<tr>
			<th>미리보기</th>
			<th>이름</th>
			<th>값</th>
			{#if hasNarrow}<th>760px 이하</th>{/if}
		</tr>
	</thead>
	<tbody>
		{#each tokens as token (token.name)}
			<tr>
				<td class="preview">
					{#if kind === 'color'}
						<span class="swatch" style:background="var({token.name})"></span>
					{:else if kind === 'space'}
						<span class="bar" style:width="var({token.name})"></span>
					{:else if kind === 'radius'}
						<span class="box" style:border-radius="var({token.name})"></span>
					{:else if kind === 'shadow'}
						<span class="box plain" style:box-shadow="var({token.name})"></span>
					{:else if token.name.startsWith('--font-size-')}
						<span style:font-size="var({token.name})">버전 16.4.4</span>
					{:else if token.name.startsWith('--font-weight-')}
						<span style:font-weight="var({token.name})">버전 16.4.4</span>
					{:else if token.name === '--font-sans'}
						<span>가나다 Abc 123</span>
					{/if}
				</td>
				<td><code>{token.name}</code></td>
				<td>{token.value}</td>
				{#if hasNarrow}<td>{token.narrow}</td>{/if}
			</tr>
		{/each}
	</tbody>
</table>

<style>
	table {
		border-collapse: collapse;
		width: 100%;
	}

	th,
	td {
		text-align: left;
		padding: var(--space-2) var(--space-3);
		border-bottom: 1px solid var(--color-border);
		vertical-align: middle;
	}

	th {
		font-size: var(--font-size-sm);
		font-weight: var(--font-weight-semibold);
		color: var(--color-text-muted);
	}

	td {
		color: var(--color-text-secondary);
	}

	.preview {
		width: 200px;
		color: var(--color-text);
	}

	code {
		font: inherit;
		font-weight: var(--font-weight-semibold);
		color: var(--color-text);
	}

	.swatch,
	.box {
		display: block;
		width: 40px;
		height: 40px;
	}

	.swatch {
		border-radius: var(--radius-sm);
		box-shadow: inset 0 0 0 1px var(--color-border);
	}

	.box {
		background: var(--color-gray-200);
	}

	.plain {
		background: var(--color-surface);
		border-radius: var(--radius-sm);
	}

	.bar {
		display: block;
		height: 12px;
		background: var(--color-accent);
	}
</style>
