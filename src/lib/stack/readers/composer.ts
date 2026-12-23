import { field, listOf, parseJson, textEntries, textOf } from '../parse.ts';
import type { Declared, InputFile } from '../types.ts';
import { open, version } from './pins.ts';

export function readComposerLock(text: string): Map<string, string> {
	const lock = parseJson(text);
	return new Map(
		['packages', 'packages-dev']
			.flatMap((name) => listOf(field(lock, name)))
			.map((entry): [string, string] => [
				(textOf(field(entry, 'name')) ?? '').toLowerCase(),
				textOf(field(entry, 'version')) ?? ''
			])
			.filter(([name, found]) => name && found)
	);
}

/** composer.json. `php`와 `ext-*`는 실행 환경의 조건이라 이름에 `/`가 있는 패키지만 센다. */
export function readComposerJson(file: InputFile, lock?: Map<string, string>): Declared[] {
	const manifest = parseJson(file.text);
	return ['require', 'require-dev']
		.flatMap((name) => textEntries(field(manifest, name)))
		.filter(([name]) => name.includes('/'))
		.map(([name, range]) => {
			const locked = lock?.get(name.toLowerCase());
			const written = locked ?? range;
			const exact =
				locked !== undefined || /^=?v?\d+\.\d+\.\d+(?:\.\d+)?(?:-[\w.]+)?$/.test(range.trim());
			return {
				source: 'packagist' as const,
				name,
				written: written.replace(/^=/, ''),
				pin: exact
					? version(written.trim().replace(/^=/, ''))
					: open(range === '*' ? 'missing' : 'range'),
				file: file.path
			};
		});
}
