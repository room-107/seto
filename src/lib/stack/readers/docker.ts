import { field, fieldsOf, parseYaml, textOf } from '../parse.ts';
import type { Declared, InputFile, Pin } from '../types.ts';
import { open, tag } from './pins.ts';

/** 누구나 받을 수 있는 레지스트리. 여기에 없으면 사내 레지스트리로 보고 이름을 잇지 않는다. */
const PUBLIC_REGISTRIES = new Set([
	'docker.io',
	'index.docker.io',
	'registry-1.docker.io',
	'registry.hub.docker.com',
	'public.ecr.aws',
	'mirror.gcr.io',
	'gcr.io',
	'ghcr.io',
	'quay.io',
	'mcr.microsoft.com',
	'registry.k8s.io',
	'docker.elastic.co',
	'docker.n8n.io',
	'cr.weaviate.io'
]);

/** Docker Hub의 이미지는 레지스트리를 떼고, 공식 이미지는 library/도 뗀다. 공식 이미지의 사본도 같다. */
const HUB =
	/^(?:(?:docker\.io|index\.docker\.io|registry-1\.docker\.io|registry\.hub\.docker\.com|mirror\.gcr\.io)\/)?(?:library\/|(?:amd64|arm64v8|arm32v7)\/)?/;

export type ImageReference = {
	/** 표(stack.config.ts)에서 찾을 이름. */
	name: string;
	tag?: string;
	digest?: string;
	/** 공개 레지스트리의 이미지가 아니다. */
	foreign: boolean;
};

export function parseImage(reference: string): ImageReference | undefined {
	const match = /^([^\s@]{1,300})(?:@([\w:.+-]+))?$/.exec(reference.trim());
	if (!match) return undefined;
	const [, path, digest] = match;
	const colon = path.lastIndexOf(':');
	const tagged = colon > path.lastIndexOf('/');
	const repository = tagged ? path.slice(0, colon) : path;
	const host = repository.includes('/') ? repository.slice(0, repository.indexOf('/')) : '';
	const hasHost = /[.:]/.test(host) || host === 'localhost';
	const name = repository
		.replace(HUB, '')
		.replace(/^public\.ecr\.aws\/docker\/library\//, '')
		.replace(/^public\.ecr\.aws\/bitnami\//, 'bitnami/');
	return {
		name,
		tag: tagged ? path.slice(colon + 1) : undefined,
		digest,
		foreign: hasHost && !PUBLIC_REGISTRIES.has(host)
	};
}

/** 변수를 거듭 겹쳐 글을 끝없이 늘리지 못하게 한다. */
const MAX_REFERENCE = 500;

type Variables = ReadonlyMap<string, string | undefined>;

/** 바깥에서 넣어 줘야 하는 변수의 이름. 값이 정해지면 비어 있다. */
type Expanded = { text: string; missing?: string };

/**
 * `$이름`, `${이름}`, `${이름:-기본값}`을 바꾼다. 기본값이 있으면 그 값을 쓴다.
 * 기본값 안에 다시 변수가 있을 수 있어 정해진 횟수만큼 되풀이한다.
 */
function expand(text: string, variables: Variables): Expanded {
	let result = text.slice(0, MAX_REFERENCE);
	let missing: string | undefined;
	for (let round = 0; round < 5 && /\$[\w{]/.test(result); round++) {
		result = result
			.replace(
				/\$\{(\w+)(?:(:?[-+?])([^${}]*))?\}|\$(\w+)/g,
				(
					_whole,
					braced: string | undefined,
					operator = '',
					other = '',
					plain: string | undefined
				) => {
					const name = braced ?? plain ?? '';
					const value = variables.get(name);
					if (operator.endsWith('+')) return value ? other : '';
					if (value) return value;
					if (operator.endsWith('-')) return other;
					missing ??= name;
					return '';
				}
			)
			.slice(0, MAX_REFERENCE);
		if (missing !== undefined) break;
	}
	if (missing === undefined && /\$[\w{]/.test(result))
		missing = result.replace(/^[^$]*\$\{?/, '').replace(/\W.*$/, '');
	return missing === undefined ? { text: result } : { text, missing };
}

function pinOf(image: ImageReference): Pin {
	if (image.foreign) return open('registry');
	if (image.tag !== undefined) return tag(image.tag);
	return image.digest ? open('digest') : open('floating', 'latest');
}

function declare(reference: string, variables: Variables, file: string): Declared | undefined {
	const { text, missing } = expand(reference, variables);
	if (missing !== undefined) {
		// `postgres:${VERSION}`처럼 이름은 적혀 있고 태그만 모르면 이름은 살린다.
		const literal = /^([^\s$]+):\$/.exec(reference.trim())?.[1];
		const image = literal ? parseImage(literal) : undefined;
		return {
			source: 'docker',
			name: image?.name ?? reference.trim().slice(0, 100),
			written: image ? reference.trim().slice((literal?.length ?? 0) + 1) : '-',
			pin: image?.foreign ? open('registry') : open('variable', missing),
			file
		};
	}
	const image = parseImage(text);
	// scratch는 빈 이미지다.
	if (!image || image.name === 'scratch') return undefined;
	return {
		source: 'docker',
		name: image.name,
		written: image.tag ?? image.digest?.slice(0, 19) ?? 'latest',
		pin: pinOf(image),
		file
	};
}

const isDeclared = (item: Declared | undefined): item is Declared => item !== undefined;

const NO_VARIABLES: Variables = new Map();

/** 컴포즈 파일. build가 있는 서비스의 image는 만들 이미지의 이름이라 읽지 않는다. */
export function readCompose(file: InputFile): Declared[] {
	const document = parseYaml(file.text.replace(/(:|-)[ \t]+!(?:reset|override)\b/g, '$1'));
	const services = field(document, 'services');
	// 1판은 services 없이 서비스가 맨 위에 있다.
	const list = Object.values(fieldsOf(services ?? document));
	return list
		.filter((service) => field(service, 'build') === undefined)
		.map((service) => textOf(field(service, 'image')))
		.filter((image) => image !== undefined)
		.map((image) => declare(image.replaceAll('$$', '$'), NO_VARIABLES, file.path))
		.filter(isDeclared);
}

/** 줄 끝의 `\`로 이은 줄을 붙이고, 주석과 여기 문서(heredoc)의 내용을 뺀다. */
function instructionsOf(text: string): string[] {
	const result: string[] = [];
	let current = '';
	let terminator = '';
	for (const raw of text.split('\n')) {
		const line = raw.trim();
		if (terminator) {
			if (line === terminator) terminator = '';
			continue;
		}
		if (line.startsWith('#')) continue;
		if (line.endsWith('\\')) {
			current += `${line.slice(0, -1)} `;
			continue;
		}
		const instruction = (current + line).trim();
		current = '';
		if (!instruction) continue;
		result.push(instruction);
		const heredoc = /^(?:RUN|COPY|ADD)\b.*?<<-?\s*["']?(\w+)["']?/i.exec(instruction);
		if (heredoc) terminator = heredoc[1];
	}
	return result;
}

/** Dockerfile의 FROM. 앞에서 만든 단계의 이름은 이미지가 아니다. */
export function readDockerfile(file: InputFile): Declared[] {
	const variables = new Map<string, string | undefined>();
	const stages = new Set<string>();
	const found: (Declared | undefined)[] = [];
	for (const instruction of instructionsOf(file.text)) {
		const argument = /^ARG\s+(\w+)(?:=(.*))?$/i.exec(instruction);
		// FROM에는 첫 FROM보다 앞에 적은 ARG만 쓸 수 있다.
		if (argument && !found.length) {
			const value = argument[2]?.trim().replace(/^(["'])(.*)\1$/, '$2');
			variables.set(argument[1], value === undefined ? undefined : expand(value, variables).text);
			continue;
		}
		const from = /^FROM\s+(?:--\S+\s+)*(\S+)(?:\s+AS\s+(\S+))?/i.exec(instruction);
		if (!from) continue;
		const [, image, stage] = from;
		const target = expand(image, variables).text.toLowerCase();
		found.push(stages.has(target) ? undefined : declare(image, variables, file.path));
		if (stage) stages.add(stage.toLowerCase());
	}
	return found.filter(isDeclared);
}
