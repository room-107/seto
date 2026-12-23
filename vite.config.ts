import path from 'node:path';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig, type TestProjectConfiguration } from 'vitest/config';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// 없는 주소에 내보낼 페이지. 정적 호스트가 404 상태와 함께 준다.
			adapter: adapter({ fallback: '404.html' })
		})
	],
	// 점검 화면이 OSV 기록을 읽을 때 수집과 같은 코드를 쓴다. 개발 서버는 src 밖을 그냥은 내주지 않는다.
	server: { fs: { allow: ['scripts/collect'] } },
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: true,
				test: {
					name: 'unit',
					environment: 'node',
					include: ['src/**/*.spec.ts', 'scripts/**/*.spec.ts']
				}
			},
			// 접근성 검사(글자 대비)가 두 테마에서 모두 돌도록 스토리를 테마마다 한 번씩 돌린다.
			...['light', 'dark'].map((theme): TestProjectConfiguration => ({
				extends: true,
				plugins: [storybookTest({ configDir: path.join(import.meta.dirname, '.storybook') })],
				test: {
					name: `storybook-${theme}`,
					env: { STORY_THEME: theme },
					browser: {
						enabled: true,
						headless: true,
						provider: playwright(),
						instances: [{ browser: 'chromium' }]
					}
				}
			}))
		]
	}
});
