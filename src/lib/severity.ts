/** 심각도 단계와 순서. 화면에 적는 이름은 메시지 파일에 있다. */
const RANKS = {
	critical: 4,
	high: 3,
	moderate: 2,
	low: 1,
	unknown: 0,
	none: -1
} as const;

export type SeverityLevel = keyof typeof RANKS;

/** 가장 심각한 단계부터. */
export const SEVERITY_LEVELS = Object.keys(RANKS) as SeverityLevel[];

export function compareSeverity(a: SeverityLevel, b: SeverityLevel): number {
	return RANKS[a] - RANKS[b];
}

export function highestSeverity(levels: readonly SeverityLevel[]): SeverityLevel {
	return levels.reduce<SeverityLevel>(
		(top, level) => (compareSeverity(level, top) > 0 ? level : top),
		'none'
	);
}
