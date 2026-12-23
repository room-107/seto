import semver from 'semver';
import { field, fieldsOf, parseToml, textOf } from '../parse.ts';
import type { Declared, InputFile, Pin } from '../types.ts';
import { open, version } from './pins.ts';
import type { LockedVersions } from './python.ts';

/** Cargo에서 `1.2`는 `^1.2`다. */
const asRange = (requirement: string) =>
	requirement
		.split(',')
		.map((part) => (/^\s*\d/.test(part) ? `^${part.trim()}` : part.trim()))
		.join(' ');

function pinOf(requirement: string, locked: ReadonlySet<string> | undefined): Pin {
	if (locked) {
		const all = [...locked];
		const range = asRange(requirement);
		const fitting =
			all.length > 1 && semver.validRange(range)
				? all.filter((candidate) => semver.satisfies(candidate, range))
				: all;
		if (fitting.length === 1) return version(fitting[0]);
		if (fitting.length) return open('ambiguous');
	}
	const exact = /^=\s*(\d+\.\d+\.\d+\S*)$/.exec(requirement)?.[1];
	if (exact) return version(exact);
	return open(!requirement || requirement === '*' ? 'missing' : 'range');
}

const TABLES = ['dependencies', 'dev-dependencies', 'build-dependencies'];

/** 작업 공간의 맨 위 Cargo.toml에 적힌 것도 그 파일에서 센다. `workspace = true`인 줄은 그쪽에서 이미 셌다. */
export function readCargoToml(file: InputFile, lock?: LockedVersions): Declared[] {
	const manifest = parseToml(file.text);
	const targets = Object.values(fieldsOf(field(manifest, 'target')));
	const tables = [
		...[manifest, ...targets].flatMap((owner) => TABLES.map((name) => field(owner, name))),
		field(field(manifest, 'workspace'), 'dependencies')
	];
	return tables
		.flatMap((table) => Object.entries(fieldsOf(table)))
		.flatMap(([key, value]): Declared[] => {
			if (field(value, 'workspace') !== undefined || field(value, 'path') !== undefined) return [];
			const name = textOf(field(value, 'package')) ?? key;
			const requirement = (textOf(value) ?? textOf(field(value, 'version')) ?? '').trim();
			const pin =
				field(value, 'git') === undefined ? pinOf(requirement, lock?.get(name)) : open('direct');
			const written = pin.kind === 'version' ? pin.version : requirement || '*';
			return [{ source: 'crates', name, written, pin, file: file.path }];
		});
}
