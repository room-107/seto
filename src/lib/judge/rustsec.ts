import type { Interval } from '#lib/data/types.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';

/**
 * RustSec advisory-db의 rust/ 폴더: 표준 라이브러리, rustdoc, cargo의 취약점 목록.
 * 항목은 TOML 머리말이 붙은 글이고, 고친 버전(patched)과 처음부터 해당 없는 버전(unaffected)을 적는다.
 */
export type RustsecAdvisory = {
	id: string;
	package: string;
	patched: string[];
	unaffected: string[];
};

export function parseRustsec(markdown: string): RustsecAdvisory | undefined {
	const toml = /```toml\n([\s\S]*?)\n```/.exec(markdown)?.[1];
	if (!toml || /^withdrawn\s*=/m.test(toml)) return undefined;
	const text = (key: string) => new RegExp(`^${key}\\s*=\\s*"([^"]*)"`, 'm').exec(toml)?.[1];
	const list = (key: string) => {
		const body = new RegExp(`^${key}\\s*=\\s*\\[([^\\]]*)\\]`, 'm').exec(toml)?.[1] ?? '';
		return [...body.matchAll(/"([^"]*)"/g)].map(([, value]) => value);
	};
	const [id, name] = [text('id'), text('package')];
	if (!id || !name) return undefined;
	return { id, package: name, patched: list('patched'), unaffected: list('unaffected') };
}

/** `< 1.26.0`처럼 그 아래는 해당 없다고 적은 버전. 다른 꼴이면 모르는 것으로 둔다. */
export function introducedIn(
	advisory: RustsecAdvisory,
	scheme: VersionScheme
): string | undefined {
	if (advisory.unaffected.length !== 1) return undefined;
	const below = /^<\s*([\d.]+)$/.exec(advisory.unaffected[0])?.[1];
	return below ? scheme.normalize(below) : undefined;
}

/**
 * NVD 분석 범위는 `1.49.0 미만`처럼 시작을 비워 두는 일이 많아서, 그 기능이 없던 버전까지 걸린다.
 * 시작이 없는 범위에만 시작 버전을 넣는다. 상한과 어긋나는 시작은 넣지 않는다.
 */
export function startingAt(
	intervals: readonly Interval[],
	introduced: string | undefined,
	scheme: VersionScheme
): Interval[] {
	return intervals.map((interval) => {
		const upper = interval.fixed ?? interval.lastAffected ?? interval.before;
		if (!introduced || interval.introduced !== undefined) return interval;
		if (upper !== undefined && scheme.compare(introduced, upper) >= 0) return interval;
		return { introduced, ...interval };
	});
}
