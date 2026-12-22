export function formatCvss(score: number): string {
	return score.toFixed(1);
}

/** 0.1%보다 낮으면 0.0%로 보이지 않게 below(예: "0.1% 미만")를 적는다. */
export function formatEpss(probability: number, below: string): string {
	if (probability < 0.001) return below;
	return `${(probability * 100).toFixed(1)}%`;
}

/**
 * 수집 시각을 한국 시간으로 적는다(2026-12-23 04:17 KST).
 * 미리 만든 화면과 브라우저에서 같은 글자가 나오도록 방문자의 시간대를 쓰지 않는다.
 */
export function formatUpdatedAt(iso: string): string | undefined {
	const time = Date.parse(iso);
	if (Number.isNaN(time)) return undefined;
	const [date, clock] = new Date(time + 9 * 60 * 60 * 1000).toISOString().split('T');
	return `${date} ${clock.slice(0, 5)} KST`;
}
