import { toolNames } from '../../../../stack.config.ts';
import { TOOL_FILES } from '../supported.ts';
import { field, parseToml, splitPath, textOf } from '../parse.ts';
import type { Declared, InputFile } from '../types.ts';
import { tag } from './pins.ts';

function declare(tool: string, written: string, file: string): Declared[] {
	if (!Object.hasOwn(toolNames, tool) || !written) return [];
	return [{ source: 'runtime', name: tool, written, pin: tag(written), file }];
}

/** .nvmrc처럼 버전 한 줄을 적는 파일과, 도구마다 한 줄인 .tool-versions. */
export function readToolFile(file: InputFile): Declared[] {
	const name = splitPath(file.path).base.toLowerCase();
	const lines = file.text
		.split('\n')
		.map((line) => line.replace(/#.*$/, '').trim())
		.filter(Boolean);
	const tool = TOOL_FILES.get(name);
	if (name === 'rust-toolchain.toml' || (tool === 'rust' && lines[0]?.startsWith('['))) {
		return declare(
			'rust',
			textOf(field(field(parseToml(file.text), 'toolchain'), 'channel')) ?? '',
			file.path
		);
	}
	if (tool) {
		// pyenv는 여러 버전을 적을 수 있고 첫 줄이 기본이다.
		return declare(tool, (lines[0] ?? '').split(/\s+/)[0], file.path);
	}
	return lines.flatMap((line) => {
		const [plugin, written = ''] = line.split(/\s+/);
		return declare(plugin, written, file.path);
	});
}
