import type { Declared, InputFile } from '../types.ts';
import { open, version } from './pins.ts';

/** `이름 버전` 또는 `이름 => 이름 버전`. */
const REQUIRE = /^([^\s"`]+|"[^"]+")\s+(v[^\s]+)$/;
const REPLACE = /^(\S+)(?:\s+v\S+)?\s+=>\s+(\S+)(?:\s+(v\S+))?$/;

/**
 * go.mod. `// indirect`는 직접 가져다 쓰지 않는 모듈이라 세지 않는다.
 * go와 toolchain 줄은 최소 버전이라 실제로 쓰는 Go의 버전을 알 수 없어 읽지 않는다.
 */
export function readGoMod(file: InputFile): Declared[] {
	const required: { name: string; version: string }[] = [];
	const replaced = new Map<string, { name: string; version?: string }>();
	let block = '';
	for (const raw of file.text.split('\n')) {
		const comment = raw.indexOf('//');
		const indirect = comment >= 0 && /^\/\/\s*indirect\b/.test(raw.slice(comment));
		const line = (comment < 0 ? raw : raw.slice(0, comment)).trim();
		if (!line) continue;
		if (line === ')') {
			block = '';
			continue;
		}
		const opened = /^(\w+)\s*\($/.exec(line);
		if (opened) {
			block = opened[1];
			continue;
		}
		const single = /^(require|replace)\s+(.+)$/.exec(line);
		const verb = block || single?.[1];
		const body = block ? line : (single?.[2] ?? '');
		if (verb === 'require' && !indirect) {
			const match = REQUIRE.exec(body);
			if (match) required.push({ name: match[1].replaceAll('"', ''), version: match[2] });
		} else if (verb === 'replace') {
			const match = REPLACE.exec(body);
			if (match) replaced.set(match[1], { name: match[2], version: match[3] });
		}
	}
	return required.map((item): Declared => {
		const target = replaced.get(item.name);
		if (target && !target.version) {
			// 저장소 안의 폴더로 바꿨다. 고친 사본일 수 있어 원래 버전으로 읽지 않는다.
			return {
				source: 'go',
				name: item.name,
				written: target.name.slice(0, 60),
				pin: open('direct'),
				file: file.path
			};
		}
		const name = target?.name ?? item.name;
		const found = target?.version ?? item.version;
		return { source: 'go', name, written: found, pin: version(found), file: file.path };
	});
}
