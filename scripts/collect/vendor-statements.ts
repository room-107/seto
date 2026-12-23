import type { Interval, Vulnerability } from '#lib/data/types.ts';
import { inInterval } from '#lib/judge/affected.ts';
import type { VersionScheme } from '#lib/versions/scheme.ts';
import type { DbSource } from '../../seto.config.ts';
import { loadElasticAdvisories } from './elastic-advisories.ts';
import { loadKafkaAdvisories } from './kafka-advisories.ts';
import { loadMongodbAdvisories } from './mongodb-advisories.ts';
import { loadRabbitmqAdvisories } from './rabbitmq-advisories.ts';
import { widen } from './vendor-ranges.ts';
import {
	beyondLineFixes,
	joinListed,
	withStatedFixes,
	withoutUnpublishedFixes,
	type VendorStatement,
	type VendorStatements
} from './vendor-statement.ts';

/**
 * CVE 기록과 제조사 자료를 함께 쓰는 제품(DbSource.statements)이 제조사 자료를 읽고 표에 반영하는 과정.
 * 범위는 CVE 기록에서 시작해 제조사 자료가 더 넓게 적은 만큼 넓히기만 한다.
 */

type Context = {
	/** NVD에서 찾은 이 제품의 CVE 번호. 공지에 번호가 다 있는 제품은 찾지 않는다. */
	findIds: () => Promise<string[]>;
	scheme: VersionScheme;
	/** 지금 지원하는 계열. */
	supported: string[];
};

const LOADERS: Record<
	NonNullable<DbSource['statements']>,
	(context: Context) => Promise<VendorStatements>
> = {
	elastic: loadElasticAdvisories,
	kafka: loadKafkaAdvisories,
	mongodb: async ({ findIds, supported }) => loadMongodbAdvisories(await findIds(), supported),
	rabbitmq: async ({ findIds, scheme }) => loadRabbitmqAdvisories(await findIds(), scheme)
};

export const loadStatements = (
	source: NonNullable<DbSource['statements']>,
	context: Context
): Promise<VendorStatements> => LOADERS[source](context);

/** 아는 범위에 제조사 자료가 더하는 범위. */
export function statedRanges(
	statement: VendorStatement | undefined,
	known: Interval[],
	scheme: VersionScheme
): Interval[] {
	if (!statement) return [];
	const { intervals, fixed, lineFixes = [] } = statement;
	return [
		...withStatedFixes(intervals, fixed, scheme),
		...beyondLineFixes(lineFixes, [...known, ...intervals], scheme)
	];
}

export const isStatedAffected = (
	version: string,
	statement: VendorStatement,
	known: Interval[],
	scheme: VersionScheme
): boolean =>
	statedRanges(statement, known, scheme).some((interval) => inInterval(version, interval, scheme));

/**
 * 지난번에 읽은 제조사 자료가 이번에 없거나 읽히지 않으면(글의 형식이 바뀌거나 이슈가 비공개로 바뀐 경우)
 * 그때 더한 범위를 그대로 쓴다. 자료가 사라졌다고 해당하던 버전이 안전해지지는 않는다.
 */
export function withPreviousStatements(
	statements: VendorStatements,
	previous: Vulnerability[]
): { statements: VendorStatements; carried: string[] } {
	const byAlias = new Map(
		[...statements.values()].flatMap((statement) =>
			[statement.id, ...statement.aliases].map((id) => [id, statement] as const)
		)
	);
	const merged = new Map(statements);
	const carried: string[] = [];
	for (const vulnerability of previous) {
		const { id, unreviewed, widened = [], intervals, aliases, published, links } = vulnerability;
		const added = unreviewed ? intervals : widened;
		const current = byAlias.get(id);
		if (!added.length || (current && !current.unread)) continue;
		carried.push(id);
		merged.set(id, {
			id,
			aliases,
			url: links.find(({ kind }) => kind === 'vendor')?.url ?? links[0]?.url ?? '',
			published,
			fixed: [],
			...current,
			intervals: [...(current?.intervals ?? []), ...added],
			...(id.startsWith('CVE-') ? {} : { standalone: vulnerability })
		});
	}
	return { statements: merged, carried };
}

/**
 * 공지 하나가 여러 CVE를 다루면 공지 번호는 그 취약점들을 구별하지 못한다. 다른 번호(aliases)로 두면
 * 서로 다른 취약점이 하나로 합쳐지므로 뺀다.
 */
export function withoutSharedAliases(statements: VendorStatements): VendorStatements {
	const owners = Map.groupBy(
		[...statements.values()].flatMap(({ id, aliases }) => aliases.map((alias) => ({ alias, id }))),
		({ alias }) => alias
	);
	return new Map(
		[...statements].map(([id, statement]) => [
			id,
			{ ...statement, aliases: statement.aliases.filter((alias) => owners.get(alias)?.length === 1) }
		])
	);
}

/** 취약점의 범위를 제조사 자료로 넓히고, 받을 수 없는 수정 버전을 고친 버전으로 적지 않는다. */
export function applyStatement(
	vulnerability: Vulnerability,
	statement: VendorStatement | undefined,
	published: string[],
	scheme: VersionScheme
): Vulnerability {
	const stated = statedRanges(statement, vulnerability.intervals, scheme);
	const wide = vulnerability.unreviewed
		? vulnerability
		: widen(vulnerability, stated, published, scheme);
	const fixes = [...(statement?.fixed ?? []), ...(statement?.lineFixes ?? [])];
	const tidy = (intervals: Interval[]) =>
		withoutUnpublishedFixes(
			withStatedFixes(joinListed(intervals, published, scheme), fixes, scheme),
			published,
			scheme
		);
	return {
		...wide,
		aliases: [...new Set([...wide.aliases, ...(statement?.aliases ?? [])])],
		intervals: tidy(wide.intervals),
		...(wide.widened ? { widened: tidy(wide.widened) } : {})
	};
}
