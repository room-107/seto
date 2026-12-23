/** 도구 하나의 버전만 적는 파일과 그 도구의 이름(stack.config.ts의 toolNames). */
export const TOOL_FILES = new Map([
	['.nvmrc', 'nodejs'],
	['.node-version', 'nodejs'],
	['.python-version', 'python'],
	['.ruby-version', 'ruby'],
	['.java-version', 'java'],
	['.go-version', 'go'],
	['rust-toolchain', 'rust']
]);

/** 화면의 "지원 파일 전체 보기"에 적는 이름. 이름이 여러 모양인 것은 가장 흔한 것을 적는다. */
export const SUPPORTED_FILES = {
	server: [
		'docker-compose.yml',
		'compose.yaml',
		'Dockerfile',
		...TOOL_FILES.keys(),
		'rust-toolchain.toml',
		'.tool-versions'
	],
	library: [
		'package.json',
		'package-lock.json',
		'pnpm-lock.yaml',
		'yarn.lock',
		'bun.lock',
		'pom.xml',
		'build.gradle',
		'build.gradle.kts',
		'libs.versions.toml',
		'requirements.txt',
		'pyproject.toml',
		'poetry.lock',
		'uv.lock',
		'pdm.lock',
		'go.mod',
		'composer.json',
		'composer.lock',
		'Gemfile',
		'Gemfile.lock',
		'Cargo.toml',
		'Cargo.lock',
		'*.csproj',
		'Directory.Packages.props',
		'packages.config'
	]
};
