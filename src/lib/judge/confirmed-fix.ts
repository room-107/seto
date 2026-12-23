import type { Interval, Vulnerability } from '#lib/data/types.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';

/**
 * 출처의 기록이 고친 버전을 적지 못한 취약점. 제조사가 릴리스 노트에 고쳤다고 적은 번호만 설정에 하나씩 적는다.
 * 제조사 자료로 범위를 좁히지 않는다는 규칙의 예외라서, 여기 적지 않은 번호에는 적용하지 않는다.
 */
export type ConfirmedFix = { id: string; fixed: string; source: string };

const isOpen = ({ fixed, before, lastAffected }: Interval) =>
	fixed === undefined && before === undefined && lastAffected === undefined;

const isAbout = ({ id, sourceId, aliases }: Vulnerability, fix: ConfirmedFix) =>
	[id, sourceId, ...aliases].includes(fix.id);

/**
 * 위쪽이 열린 범위를 고친 버전에서 닫는다. 끝이 적힌 범위는 건드리지 않는다.
 * unused는 닫을 범위가 없던 예외다. 출처가 고친 버전을 적었거나 번호가 없어진 것이라 설정에서 지우면 된다.
 */
export function applyConfirmedFixes(
	vulnerabilities: Vulnerability[],
	fixes: ConfirmedFix[],
	scheme: VersionScheme
): { vulnerabilities: Vulnerability[]; unused: ConfirmedFix[] } {
	const used = new Set<ConfirmedFix>();
	const closed = vulnerabilities.map((vulnerability) => {
		const fix = fixes.find((each) => isAbout(vulnerability, each));
		if (!fix) return vulnerability;
		const closes = (interval: Interval) =>
			isOpen(interval) &&
			(interval.introduced === undefined || scheme.compare(interval.introduced, fix.fixed) < 0);
		if (!vulnerability.intervals.some(closes)) return vulnerability;
		used.add(fix);
		const close = (interval: Interval): Interval =>
			closes(interval) ? { ...interval, fixed: fix.fixed } : interval;
		const { intervals, widened, references = [] } = vulnerability;
		return {
			...vulnerability,
			references: [
				{ kind: 'release' as const, url: fix.source },
				...references.filter(({ url }) => url !== fix.source)
			],
			intervals: intervals.map(close),
			...(widened ? { widened: widened.map(close) } : {})
		};
	});
	return { vulnerabilities: closed, unused: fixes.filter((fix) => !used.has(fix)) };
}

/** 예외로 닫은 취약점의 고친 버전 이상인지. 출처는 여전히 해당한다고 답할 수 있어 대조에서 예외로 센다. */
export function isConfirmedFixed(
	version: string,
	vulnerability: Vulnerability | undefined,
	fixes: ConfirmedFix[],
	scheme: VersionScheme
): boolean {
	const normalized = scheme.normalize(version);
	if (!normalized || !vulnerability) return false;
	return fixes.some(
		(fix) => isAbout(vulnerability, fix) && scheme.compare(normalized, fix.fixed) >= 0
	);
}
