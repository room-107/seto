import type { PackageSummary } from '#lib/data/types.ts';
import { languageOfPackage } from './packages.ts';

export const MAX_NEARBY = 8;

/**
 * 패키지 화면에서 이어 볼 패키지. 이름이 같은 것, 역할과 언어가 같은 것, 역할만 같은 것 순이다.
 * 데이터베이스와 Tomcat처럼 언어가 없는 제품은 어느 언어와도 같이 쓰므로 언어가 같은 것으로 본다.
 * 목록에서 자기 다음 것부터 한 바퀴를 돌아, 앞쪽의 많이 쓰는 패키지로만 링크가 몰리지 않게 한다.
 */
export function nearbyPackages(
	current: PackageSummary,
	packages: readonly PackageSummary[]
): PackageSummary[] {
	const at = packages.findIndex(({ slug }) => slug === current.slug);
	const name = current.name.toLowerCase();
	const language = languageOfPackage(current);
	const sameName = (other: PackageSummary) => other.name.toLowerCase() === name;
	const sameLanguage = (other: PackageSummary) => {
		const theirs = languageOfPackage(other);
		return !language || !theirs || theirs === language;
	};
	const distance = (other: PackageSummary) => (sameName(other) ? 0 : sameLanguage(other) ? 1 : 2);
	return [...packages.slice(at + 1), ...packages.slice(0, at)]
		.filter((other) => sameName(other) || other.role === current.role)
		.toSorted((a, b) => distance(a) - distance(b))
		.slice(0, MAX_NEARBY);
}
