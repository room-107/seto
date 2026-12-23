/**
 * 계열(8.3, 22, 17)마다의 지원 종료. 값이 날짜면 그날 끝나고, true면 끝났지만 날짜를 모르고,
 * false면 지원 중이다. 언어와 서버는 제조사가 지원이 끝난 계열을 새 취약점에 대해 평가하지 않는다.
 */
export type Lifecycle = Record<string, string | boolean>;

/** 그 계열의 지원이 이미 끝났으면 끝난 날(모르면 true)을 준다. 지원 중이거나 목록에 없으면 undefined다. */
export function endedOn(line: string, lifecycle: Lifecycle, today: string): string | true | undefined {
	const eol = lifecycle[line];
	if (eol === true) return true;
	return typeof eol === 'string' && eol <= today ? eol : undefined;
}

/** 그날 지원 중이던 계열. 제조사는 이 계열들만 평가해서 영향 여부를 적는다. */
export function supportedOn(lifecycle: Lifecycle, day: string): string[] {
	return Object.keys(lifecycle).filter((line) => endedOn(line, lifecycle, day) === undefined);
}
