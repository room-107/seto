import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// 없는 주소에 내보낼 페이지. 정적 호스트가 404 상태와 함께 준다.
			adapter: adapter({ fallback: '404.html' }),
			// 스크립트를 한 파일로 묶는다. 나뉘어 있으면 하나만 못 받아도 SvelteKit이 미리 만든 본문을 지우고
			// 색인을 막는 오류 화면을 그려서, 구글이 멀쩡한 페이지를 색인에서 뺀다.
			output: { bundleStrategy: 'single' }
		})
	],
	// 점검 화면이 OSV 기록을 읽을 때 수집과 같은 코드를 쓴다. 개발 서버는 src 밖을 그냥은 내주지 않는다.
	server: { fs: { allow: ['scripts/collect'] } },
	test: {
		expect: { requireAssertions: true },
		environment: 'node',
		include: ['src/**/*.spec.ts', 'scripts/**/*.spec.ts']
	}
});
