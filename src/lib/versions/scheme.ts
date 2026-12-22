/** 종류마다 다른 버전 규칙. 판정과 정렬은 이 인터페이스만 쓴다. */
export type VersionScheme = {
	/** 비교할 수 있는 형태로 맞춘다. 해석할 수 없으면 undefined. */
	normalize(version: string): string | undefined;
	/** normalize를 거친 두 버전을 비교한다. */
	compare(a: string, b: string): number;
	isPrerelease(version: string): boolean;
	/** 메이저 필터와 안전한 버전 계산에 쓰는 계열. */
	line(version: string): string;
};
