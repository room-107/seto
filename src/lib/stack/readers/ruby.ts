import type { Declared, InputFile } from '../types.ts';
import { open, tag, version } from './pins.ts';

export type GemLock = { versions: Map<string, string>; direct: Map<string, string>; ruby?: string };

const PLATFORM = /-(?:x86|x64|arm|aarch|java|universal|mingw|mswin).*$/;

/** Gemfile.lock. specs의 네 칸 들여쓴 줄이 정해진 버전이고, DEPENDENCIES가 직접 적은 gem이다. */
export function readGemLock(text: string): GemLock {
	const versions = new Map<string, string>();
	const direct = new Map<string, string>();
	let ruby: string | undefined;
	let section = '';
	for (const line of text.split('\n')) {
		if (/^[A-Z][A-Z ]*\s*$/.test(line)) {
			section = line.trim();
			continue;
		}
		if (section === 'GEM') {
			const match = /^ {4}([\w.-]+) \(([^()\s]+)\)\s*$/.exec(line);
			if (match) versions.set(match[1], match[2].replace(PLATFORM, ''));
		} else if (section === 'DEPENDENCIES') {
			const match = /^ {2}([\w.-]+)!?(?: \(([^()]*)\))?!?\s*$/.exec(line);
			if (match) direct.set(match[1], match[2] ?? '');
		} else if (section === 'RUBY VERSION') {
			ruby = /^\s+ruby (\d+\.\d+\.\d+)/.exec(line)?.[1] ?? ruby;
		}
	}
	return { versions, direct, ruby };
}

function declare(name: string, constraint: string, file: string, lock?: GemLock): Declared {
	const locked = lock?.versions.get(name);
	const exact = /^=?\s*(\d+\.\d+[\w.]*)$/.exec(constraint)?.[1];
	const found = locked ?? exact;
	return {
		source: 'rubygems',
		name,
		written: found ?? (constraint || '*'),
		pin: found ? version(found) : open(constraint ? 'range' : 'missing'),
		file
	};
}

/** Gemfile은 Ruby 프로그램이다. 이름을 글자로 적은 gem 줄과 ruby 줄만 읽는다. */
export function readGemfile(file: InputFile, lock?: GemLock): Declared[] {
	const found: Declared[] = [];
	for (const raw of file.text.split('\n')) {
		const line = raw.trim().slice(0, 1000);
		const gem = /^gem[\s(]+["']([\w.-]+)["'](.*)$/.exec(line);
		if (gem) {
			const [, name, rest] = gem;
			const options = rest.search(/\b\w+:|:\w+\s*=>|#/);
			const constraints = [
				...(options < 0 ? rest : rest.slice(0, options)).matchAll(/["']([^"']*)["']/g)
			];
			const elsewhere = /\b(?:git|github|path)(?::|\s*=>)/.test(rest);
			const item = declare(name, constraints.map((match) => match[1]).join(', '), file.path, lock);
			found.push(elsewhere ? { ...item, written: '-', pin: open('direct') } : item);
			continue;
		}
		const ruby = /^ruby[\s(]+["'](\d+(?:\.\d+)*)["']/.exec(line)?.[1];
		if (ruby)
			found.push({
				source: 'runtime',
				name: 'ruby',
				written: ruby,
				pin: tag(ruby),
				file: file.path
			});
	}
	return found;
}

export function readGemLockOnly(file: InputFile): Declared[] {
	const lock = readGemLock(file.text);
	const gems = [...lock.direct].map(([name, constraint]) =>
		declare(name, constraint, file.path, lock)
	);
	const { ruby } = lock;
	return ruby
		? [...gems, { source: 'runtime', name: 'ruby', written: ruby, pin: tag(ruby), file: file.path }]
		: gems;
}
