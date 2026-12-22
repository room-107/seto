export function formatCvss(score: number): string {
	return score.toFixed(1);
}

/** 0.1%보다 낮으면 0.0%로 보이지 않게 below(예: "0.1% 미만")를 적는다. */
export function formatEpss(probability: number, below: string): string {
	if (probability < 0.001) return below;
	return `${(probability * 100).toFixed(1)}%`;
}
