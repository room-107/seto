/** 종류마다 다른 버전 규칙. 판정과 정렬은 이 인터페이스만 쓴다. */
export type VersionScheme = {
	/** 비교할 수 있는 형태로 맞춘다. 해석할 수 없으면 undefined. */
	normalize(version: string): string | undefined;
	/** normalize를 거친 두 버전을 비교한다. */
	compare(a: string, b: string): number;
	isPrerelease(version: string): boolean;
	/** 메이저 필터와 권장 버전 계산에 쓰는 계열. */
	line(version: string): string;
	/**
	 * 같은 번호를 실행 환경마다 따로 배포할 때 그 환경(guava의 jre와 android). 권장 버전은 같은 환경용에서
	 * 먼저 고른다. 환경을 나눠 배포하지 않는 종류에는 없다.
	 */
	variant?(version: string): string | undefined;
};
