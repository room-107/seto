/**
 * 관련 패키지가 본체와 같은 번호로 함께 배포되는지(lockstep) 가린다.
 * react-server-dom-webpack은 react와 같은 번호로 나오지만, @sveltejs/adapter-node는 따로 번호를 매긴다.
 * 따로 번호를 매기는 패키지도 우연히 같은 번호가 생기므로(astro 어댑터 19~51%), 기준을 높게 둔다.
 */
export const LOCKSTEP_SHARE = 0.85;

/** 관련 패키지의 정식 버전 중 본체에도 같은 번호가 있는 비율이 기준 이상이면 함께 배포된다고 본다. */
export function isLockstep(related: readonly string[], main: ReadonlySet<string>): boolean {
	if (related.length === 0) return false;
	const shared = related.filter((version) => main.has(version)).length;
	return shared / related.length >= LOCKSTEP_SHARE;
}
