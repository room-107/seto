import type { Interval, Vulnerability } from '#lib/data/types.ts';
import { inInterval } from '#lib/judge/affected.ts';
import type { Messages } from '#lib/i18n/index.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';

/** 범위를 문장으로 적는 말. 언어마다 다르다. */
export type RangeText = Messages['range'];

export type RangeLine = {
	/** 한국어 예: "15.0.0 이상 15.5.29 미만" */
	range: string;
	/** 고쳐진 버전. 없으면 패치 없음. */
	patch?: string;
	/** 보고 있는 버전이 이 범위에 든다. */
	current: boolean;
};

const MAX_LISTED = 12;

function describe(interval: Interval, text: RangeText): string {
	const from = interval.introduced ? text.from(interval.introduced) : '';
	const upper = interval.fixed ?? interval.before;
	const to = upper
		? text.before(upper)
		: interval.lastAffected
			? text.upTo(interval.lastAffected)
			: '';
	if (from && to) return text.join(from, to);
	return from || to || text.all;
}

/** 상세 화면의 영향 범위 목록. 범위 밖에 낱개로 적힌 버전은 마지막 줄에 모은다. */
export function describeRanges(
	vulnerability: Pick<Vulnerability, 'intervals' | 'exact'>,
	scheme: VersionScheme | undefined,
	text: RangeText,
	current?: string
): RangeLine[] {
	const normalized = current && scheme ? scheme.normalize(current) : undefined;
	// 출처는 범위를 아무 순서로나 적는다. 낮은 버전의 범위부터 보여준다.
	const ordered = scheme
		? vulnerability.intervals.toSorted((a, b) => {
				if (a.introduced === undefined || b.introduced === undefined) {
					return Number(a.introduced !== undefined) - Number(b.introduced !== undefined);
				}
				return scheme.compare(a.introduced, b.introduced);
			})
		: vulnerability.intervals;
	const lines: RangeLine[] = ordered.map((interval) => ({
		range: describe(interval, text),
		patch: interval.fixed,
		current: Boolean(normalized && scheme && inInterval(normalized, interval, scheme))
	}));
	const loose = (vulnerability.exact ?? []).filter(
		(version) =>
			!scheme || !vulnerability.intervals.some((interval) => inInterval(version, interval, scheme))
	);
	if (loose.length) {
		const listed = loose.slice(0, MAX_LISTED).join(', ');
		lines.push({
			range: loose.length > MAX_LISTED ? `${listed} ${text.more(loose.length - MAX_LISTED)}` : listed,
			current: Boolean(normalized && loose.includes(normalized))
		});
	}
	return lines;
}
