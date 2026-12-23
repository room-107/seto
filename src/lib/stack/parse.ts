import { FAILSAFE_SCHEMA, load, mergeTag } from 'js-yaml';
import { parse as parseTomlText } from 'smol-toml';

/**
 * 남이 만든 파일을 읽는 도구. 실행하는 것은 없고, 모양이 다르면 빈 값으로 읽는다.
 * 파일에서 온 이름을 객체의 키로 다시 쓰지 않는다. 찾아볼 표가 필요하면 Map에 담는다.
 */

export type Fields = Record<string, unknown>;

export function fieldsOf(value: unknown): Fields {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
		? (value as Fields)
		: {};
}

/** 물려받은 속성(constructor, __proto__)은 읽지 않는다. */
export function field(value: unknown, name: string): unknown {
	const fields = fieldsOf(value);
	return Object.hasOwn(fields, name) ? fields[name] : undefined;
}

export function listOf(value: unknown): unknown[] {
	return Array.isArray(value) ? value : [];
}

export function textOf(value: unknown): string | undefined {
	return typeof value === 'string' ? value : undefined;
}

/** 이름과 글자 값의 짝. 값이 글자가 아닌 것은 뺀다. */
export function textEntries(value: unknown): [string, string][] {
	return Object.entries(fieldsOf(value)).filter(
		(entry): entry is [string, string] => typeof entry[1] === 'string'
	);
}

export function parseJson(text: string): unknown {
	return JSON.parse(text.replace(/^\uFEFF/, ''));
}

/** 값을 모두 글자로 읽는다. `3.10`이 숫자 3.1이 되지 않는다. */
const TEXT_SCHEMA = FAILSAFE_SCHEMA.withTags(mergeTag);

/**
 * 닫는 괄호만 있는 줄. 키와 같은 자리까지 내어 쓰는 컴포즈 파일이 많고 도커도 받아 주지만,
 * YAML 규격으로는 들여쓰기가 모자란 것이라 넉넉히 들여 쓴다.
 */
const CLOSING_LINE = /^[ \t]*(?=[\]}][\]},]*[ \t]*(?:#.*)?$)/gm;

export function parseYaml(text: string): unknown {
	return load(text.replace(CLOSING_LINE, ' '.repeat(40)), {
		schema: TEXT_SCHEMA,
		json: true,
		maxAliases: 1000,
		maxDepth: 50
	});
}

export function parseToml(text: string): unknown {
	return parseTomlText(text.replace(/^\uFEFF/, ''));
}

export type XmlNode = {
	name: string;
	attributes: Map<string, string>;
	children: XmlNode[];
	text: string;
};

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

/** 기본 엔티티만 푼다. DOCTYPE이 정의한 엔티티는 글자 그대로 둔다. */
const decode = (text: string) =>
	text.replace(/&(lt|gt|amp|quot|apos);/g, (_, name: string) => ENTITIES[name]);

const MAX_XML_DEPTH = 100;

/**
 * pom.xml과 csproj를 읽을 만큼의 XML. 주석, 선언, DOCTYPE은 건너뛰고 CDATA는 글자로 읽는다.
 * 앞에서부터 한 번만 훑는다.
 */
export function parseXml(source: string): XmlNode {
	const root: XmlNode = { name: '', attributes: new Map(), children: [], text: '' };
	const stack = [root];
	let at = 0;
	const skipTo = (end: string, from: number) => {
		const found = source.indexOf(end, from);
		if (found < 0) throw new Error(`XML: ${end} not found`);
		return found + end.length;
	};
	while (at < source.length) {
		const open = source.indexOf('<', at);
		const current = stack[stack.length - 1];
		current.text += decode(source.slice(at, open < 0 ? undefined : open));
		if (open < 0) break;
		if (source.startsWith('<!--', open)) at = skipTo('-->', open + 4);
		else if (source.startsWith('<![CDATA[', open)) {
			at = skipTo(']]>', open + 9);
			current.text += source.slice(open + 9, at - 3);
		} else if (source[open + 1] === '?') at = skipTo('?>', open + 2);
		else if (source[open + 1] === '!') at = skipTo('>', open + 2);
		else {
			at = skipTo('>', open + 1);
			const tag = source.slice(open + 1, at - 1);
			if (tag.startsWith('/')) {
				if (stack.length === 1 || stack.pop()?.name !== tag.slice(1).trim()) {
					throw new Error(`XML: unexpected </${tag.slice(1, 40)}>`);
				}
				continue;
			}
			const empty = tag.endsWith('/');
			const name = /^[^\s/]+/.exec(tag)?.[0] ?? '';
			const attributes = new Map(
				[...tag.slice(name.length).matchAll(/([\w:.-]+)=(?:"([^"]*)"|'([^']*)')/g)].map((match) => [
					match[1],
					decode(match[2] ?? match[3] ?? '')
				])
			);
			const node: XmlNode = { name, attributes, children: [], text: '' };
			current.children.push(node);
			if (!empty) {
				if (stack.length > MAX_XML_DEPTH) throw new Error('XML: too deep');
				stack.push(node);
			}
		}
	}
	if (stack.length > 1) throw new Error('XML: unclosed element');
	return root;
}

export const childrenOf = (node: XmlNode | undefined, name: string): XmlNode[] =>
	node?.children.filter((child) => child.name === name) ?? [];

export const childOf = (node: XmlNode | undefined, ...path: string[]): XmlNode | undefined =>
	path.reduce<XmlNode | undefined>((found, name) => childrenOf(found, name)[0], node);

export const childText = (node: XmlNode | undefined, ...path: string[]): string | undefined =>
	childOf(node, ...path)?.text.trim() || undefined;

/** 폴더와 파일 이름. 폴더가 없으면 빈 글자다. */
export function splitPath(path: string): { dir: string; base: string } {
	const at = path.lastIndexOf('/');
	return { dir: path.slice(0, Math.max(0, at)), base: path.slice(at + 1) };
}

/** 그 폴더와 위 폴더를 가까운 순서로. `a/b`면 a/b, a, 맨 위다. */
export function ancestorsOf(dir: string): string[] {
	const parts = dir ? dir.split('/') : [];
	return [...parts.map((_, index) => parts.slice(0, parts.length - index).join('/')), ''];
}

/** `../pom.xml` 같은 상대 경로를 저장소 안의 경로로. */
export function joinPath(dir: string, relative: string): string {
	const parts = dir ? dir.split('/') : [];
	for (const part of relative.split('/')) {
		if (part === '..') parts.pop();
		else if (part && part !== '.') parts.push(part);
	}
	return parts.join('/');
}
