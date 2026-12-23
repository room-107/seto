import type { EcosystemId } from '#lib/data/types.ts';

/** 메인 목록을 거르는 두 기준. 역할은 설정에서 정하고, 언어는 저장소 종류에서 나온다(없으면 설정에서 준다). */

/** 화면에 적는 이름은 메시지 파일에 있다. */
export const ROLE_IDS = [
	'frontend',
	'backend',
	'common',
	'database',
	'infra',
	'runtime',
	'mobile',
	'desktop'
] as const;

export type RoleId = (typeof ROLE_IDS)[number];

export const LANGUAGES = {
	javascript: 'JavaScript',
	java: 'Java',
	python: 'Python',
	php: 'PHP',
	ruby: 'Ruby',
	go: 'Go',
	rust: 'Rust',
	csharp: 'C#'
} as const;

export type LanguageId = keyof typeof LANGUAGES;

export const LANGUAGE_IDS = Object.keys(LANGUAGES) as LanguageId[];

const LANGUAGE_BY_ECOSYSTEM: Partial<Record<EcosystemId, LanguageId>> = {
	npm: 'javascript',
	maven: 'java',
	pypi: 'python',
	packagist: 'php',
	rubygems: 'ruby',
	go: 'go',
	crates: 'rust',
	nuget: 'csharp'
};

/** 저장소 종류로 아는 언어. 데이터베이스·서버는 언어가 없다. */
export function languageOf(ecosystem: EcosystemId): LanguageId | undefined {
	return LANGUAGE_BY_ECOSYSTEM[ecosystem];
}
