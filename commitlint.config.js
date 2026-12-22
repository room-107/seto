/**
 * Udacity 커밋 메시지 규칙. https://udacity.github.io/git-styleguide/
 *
 *   type: Subject
 *
 *   body
 *
 *   footer
 *
 * - type은 아래 일곱 가지 중 하나고 범위(scope)는 쓰지 않는다
 * - 제목은 50자 이하, 마침표 없이, 영어로 쓸 때는 대문자로 시작한다
 * - 본문은 한 줄 띄우고 쓰며 한 줄은 72자 이하다
 */
export default {
	rules: {
		'type-enum': [2, 'always', ['feat', 'fix', 'docs', 'style', 'refactor', 'test', 'chore']],
		'type-case': [2, 'always', 'lower-case'],
		'type-empty': [2, 'never'],
		'scope-empty': [2, 'always'],
		'subject-empty': [2, 'never'],
		'subject-max-length': [2, 'always', 50],
		'subject-full-stop': [2, 'never', '.'],
		'subject-case': [2, 'always', ['sentence-case']],
		'body-leading-blank': [2, 'always'],
		'body-max-line-length': [2, 'always', 72],
		'footer-leading-blank': [2, 'always']
	}
};
