import { defineConfig } from '@playwright/test';

const SHARE = '**/share.e2e.ts';

export default defineConfig({
	// 앞의 것이 뜬 뒤에 다음 것을 띄우므로 뒤의 서버는 앞에서 만든 빌드를 쓴다.
	webServer: [
		{
			command: 'pnpm build && pnpm preview',
			port: 4173,
			reuseExistingServer: !process.env.CI
		},
		{
			command: 'pnpm preview:pages',
			port: 4174,
			timeout: 120_000,
			reuseExistingServer: !process.env.CI
		}
	],
	testDir: 'src',
	testMatch: '**/*.e2e.ts',
	projects: [
		{ name: 'static', testIgnore: SHARE, use: { baseURL: 'http://localhost:4173' } },
		// 짧은 공유 링크는 Pages Functions와 D1이 있어야 해서 wrangler로 띄운 서버에서 본다.
		{ name: 'pages', testMatch: SHARE, use: { baseURL: 'http://localhost:4174' } }
	]
});
