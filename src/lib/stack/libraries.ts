import type { Vulnerability } from '#lib/data/types.ts';
import type { SaferVersion } from '#lib/judge/safe.ts';
import { nameKey } from './catalog.ts';
import type { StackItem } from './items.ts';
import { parseRange, writtenFloor } from './ranges.ts';
import type { StackSource } from './types.ts';

/** 등록되지 않아 OSV에 직접 물어보는 라이브러리. 화면은 여기까지만 알고, 묻는 일은 osv.ts가 한다. */

export type LibrarySource = Exclude<StackSource, 'docker' | 'runtime'>;

export type Library = {
	source: LibrarySource;
	name: string;
	version: string;
	/** 범위로 적혀 있으면 그 글이다. version은 그 범위의 가장 낮은 버전이다. */
	range?: string;
};

export type LibraryCheck =
	/** 권장 버전은 OSV의 답만으로 확인했을 때만 있다. 메이저가 올라가면 safe 대신 saferLine에 적는다. */
	| ({
			status: 'affected';
			vulnerabilities: Vulnerability[];
			/** 권장 버전을 확인하다 답을 받지 못했다. */
			unsettled?: true;
	  } & SaferVersion)
	| { status: 'clean' }
	/** 공개된 버전인지 확인되지 않았다. OSV는 모르는 이름에도 빈 답을 주므로 취약점이 없다고 할 수 없다. */
	| { status: 'unlisted' }
	| { status: 'failed' };

/** libraryKey마다의 결과. 아직 묻지 않은 것은 없다. */
export type LibraryChecks = ReadonlyMap<string, LibraryCheck>;

export const libraryKey = ({ source, name, version }: Library): string =>
	`${source}\n${name}\n${version}`;

/** OSV에 물어볼 수 있는 것. 등록되지 않은 라이브러리고, 버전이나 범위의 가장 낮은 버전을 알아야 한다. */
export function libraryOf({ slug, source, name, pin, written }: StackItem): Library | undefined {
	if (slug || !source || source === 'docker' || source === 'runtime') return undefined;
	const library = { source, name: source === 'pypi' ? nameKey(source, name) : name };
	if (pin.kind === 'version') return { ...library, version: pin.version };
	if (pin.kind !== 'open' || pin.reason !== 'range') return undefined;
	const range = parseRange(written, source);
	const floor = range && writtenFloor(range);
	return floor === undefined ? undefined : { ...library, version: floor, range: written };
}

/** 지금 있는 것은 모두 OSV에 보내도 된다고 했다. 나중에 더하는 것에는 미치지 않는다. */
export const allowSending = (items: StackItem[]): StackItem[] =>
	items.map((item) => (libraryOf(item) ? { ...item, send: true } : item));

/** 아직 결과가 없거나 실패한 라이브러리. 겹치는 것은 한 번만 넣는다. */
export function withoutResult(libraries: Library[], checks: LibraryChecks): Library[] {
	const found = new Map(libraries.map((library) => [libraryKey(library), library]));
	return [...found].flatMap(([key, library]) =>
		(checks.get(key)?.status ?? 'failed') === 'failed' ? [library] : []
	);
}

/** 보내도 되는 것 가운데 아직 결과가 없거나 실패한 라이브러리. */
export const librariesToCheck = (items: StackItem[], checks: LibraryChecks): Library[] =>
	withoutResult(
		items.filter(({ send }) => send).flatMap((item) => libraryOf(item) ?? []),
		checks
	);
