import { childText, parseXml, type XmlNode } from '../parse.ts';
import type { Declared, InputFile, Pin } from '../types.ts';
import { open, version } from './pins.ts';

function* walk(node: XmlNode): Generator<XmlNode> {
	yield node;
	for (const child of node.children) yield* walk(child);
}

const attribute = (node: XmlNode, name: string): string | undefined =>
	node.attributes.get(name)?.trim() || childText(node, name);

/** NuGet은 직접 적은 `1.2.3`을 그 버전으로 설치한다. 꺾쇠 범위와 `*`는 정해진 버전이 아니다. */
function pinOf(written: string | undefined): Pin {
	if (!written) return open('missing');
	const variable = /\$\((\w+)\)/.exec(written)?.[1];
	if (variable) return open('variable', variable);
	const exact = /^\[([^,[\]()]+)\]$/.exec(written)?.[1];
	if (exact) return version(exact.trim());
	return /[*,[\]()]/.test(written) ? open('range') : version(written);
}

const collect = (file: InputFile, element: string): XmlNode[] =>
	[...walk(parseXml(file.text))].filter((node) => node.name === element);

/** Directory.Packages.props가 정한 버전. */
export function readCentralVersions(file: InputFile): Map<string, string> {
	return new Map(
		collect(file, 'PackageVersion')
			.map((node): [string, string] => [
				(attribute(node, 'Include') ?? '').toLowerCase(),
				attribute(node, 'Version') ?? ''
			])
			.filter(([name, found]) => name && found)
	);
}

export function readNugetProject(file: InputFile, central?: Map<string, string>): Declared[] {
	return collect(file, 'PackageReference').flatMap((node): Declared[] => {
		const name = attribute(node, 'Include');
		if (!name) return [];
		const written =
			attribute(node, 'VersionOverride') ??
			attribute(node, 'Version') ??
			central?.get(name.toLowerCase());
		return [
			{ source: 'nuget', name, written: written ?? '-', pin: pinOf(written), file: file.path }
		];
	});
}

export function readNugetConfig(file: InputFile): Declared[] {
	return collect(file, 'package').flatMap((node): Declared[] => {
		const [name, written] = [attribute(node, 'id'), attribute(node, 'version')];
		return name && written
			? [{ source: 'nuget', name, written, pin: version(written), file: file.path }]
			: [];
	});
}
