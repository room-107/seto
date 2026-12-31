/** 문단 하나가 이보다 길면 문장 끝에서 끊는다. 재현 절차를 한 문단에 통째로 적은 드문 글을 막는 상한이다. */
const PARAGRAPH_LIMIT = 2000;
/** "Impact", "Summary:"처럼 설명 없이 이름만 적은 줄은 문단으로 치지 않는다. */
const LABEL_LIMIT = 40;
/** GitHub 권고문 양식의 안내 문구. 작성자가 지우지 않고 남긴 것이라 내용이 아니다. */
const TEMPLATE_PROMPTS = [
	'What kind of vulnerability is it? Who is impacted?',
	'Has the problem been patched? What versions should users upgrade to?',
	'Is there a way for users to fix or remediate the vulnerability without upgrading?',
	'Are there any links users can visit to find out more?'
];

/**
 * 글을 양쪽에서 감싼 별표(`*기울임*`, `**굵게**`)만 강조 표시다.
 * CVE 기록은 마크다운이 아닌 글이 많아서, 와일드카드(`*`)나 `*printf`의 별표까지 빼면 뜻이 달라진다.
 * 닫는 따옴표 바로 앞의 별표(`"-gen-*" or "-gnat*"`)는 강조를 여는 자리가 아니다.
 */
const STAR_EMPHASIS =
	/(?<![\w/.*\\])(\*{1,3})(?![\s*/.,)]|["'”’](?!\w))([^*]*?[^\s*])\1(?![\w*/])/g;

/** 글을 감싸 꾸미는 HTML 태그. `<script>`나 `<template>`은 취약점 설명이 말하는 대상이라 넣지 않는다. */
const FORMAT_TAG =
	/<\/?(a|abbr|b|blockquote|center|code|del|details|div|em|font|h[1-6]|i|ins|kbd|li|ol|p|pre|samp|small|span|strong|sub|summary|sup|table|tbody|td|th|thead|tr|u|ul)(?:\s[^<>]*)?>/gi;

/**
 * 서식으로 쓴 HTML만 뺀다. 꺾쇠를 모두 태그로 읽으면 `<pid>` 같은 자리 표시나
 * `< 3.11 … > 2.0`처럼 부등호 사이에 있는 글이 통째로 사라진다.
 */
function stripHtml(text: string): string {
	const lower = text.toLowerCase();
	return (
		text
			.replace(/^[ \t]*<!--[\s\S]*?-->/gm, ' ')
			.replace(/<(https?:\/\/[^\s<>]+)>/g, '$1')
			// `<br> tags`처럼 뒤에 말이 이어지면 줄바꿈이 아니라 태그 이름을 말하는 글이다.
			.replace(/<img\s[^<>]*\bsrc=[^<>]*>|<[bh]r\s*\/?>(?! \w)/gi, ' ')
			.replace(FORMAT_TAG, (tag, name: string) => (lower.includes(`</${name.toLowerCase()}>`) ? ' ' : tag))
	);
}

/** 마크다운 한 덩어리를 평문 한 줄로 바꾼다. */
function toPlain(block: string): string {
	return block
		.replace(/^\s*#{1,6}\s+.*$/gm, ' ')
		.replace(/^\s*>+\s?/gm, '')
		.replace(/^\s*\*\s+/gm, '')
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
		// 굵은 글씨 안에 기울임이 든 글이 있어서 안쪽부터 두 번 뺀다.
		.replace(STAR_EMPHASIS, '$2')
		.replace(STAR_EMPHASIS, '$2')
		// 밑줄도 글을 감쌀 때만 강조 표시다. `_bsontype`처럼 이름 앞에 붙은 밑줄과 `__proto__` 같은 이름은 둔다.
		.replace(
			/(?<![A-Za-z0-9_])(?!__[A-Za-z0-9]+__(?![A-Za-z0-9_]))_+(?=\S)([^_\n]*?\S)_+(?![A-Za-z0-9_])/g,
			'$1'
		)
		.replace(/\s+/g, ' ')
		.trim();
}

const isLabel = (text: string) => text.length <= LABEL_LIMIT && !/[.!?。]$/.test(text);

/** NATS 공지가 맨 앞에 적는 원문 주소 줄. */
const isCanonicalNote = (text: string) => /^\(This advisory is canonically \S+\)$/.test(text);

const isFiller = (text: string) =>
	isLabel(text) || isCanonicalNote(text) || TEMPLATE_PROMPTS.includes(text);

/** 문장이 끝나는 자리. "e.g. "처럼 줄임말 뒤의 마침표는 문장 끝으로 보지 않는다. */
function sentenceEnds(text: string): number[] {
	return [...text.matchAll(/[.!?](?=\s)/g)]
		.filter((match) => !/\b(?:e\.g|i\.e|etc|vs|cf|approx|incl|aka|a\.k\.a)$/i.test(text.slice(0, match.index)))
		.map((match) => match.index + 1);
}

/**
 * 상한을 넘는 글을 상한 안의 마지막 문장 끝에서 끊는다. 글자 수로 문장 중간을 자르지 않는다.
 * 상한 안에 문장 끝이 없으면 그 문장이 끝나는 데까지 둔다.
 */
function cutAtSentence(text: string, limit: number): string {
	if (text.length <= limit) return text;
	const ends = sentenceEnds(text);
	const end = ends.findLast((index) => index <= limit) ?? ends[0];
	return end ? text.slice(0, end) : text;
}

/** 글의 첫 문장. 제목이 따로 없는 출처(CVE 기록)에서 제목으로 쓴다. 길어도 문장을 자르지 않는다. */
export function firstSentence(text: string): string {
	const plain = text.replace(/\s+/g, ' ').trim();
	const end = sentenceEnds(plain)[0];
	return end ? plain.slice(0, end) : plain;
}

/**
 * 문단이 쌍점으로 끝나면 뒤에 코드나 목록이 이어지던 자리다. 뒤가 없으니 문장을 맺는다.
 * 마지막이 "A crafted input such as:"처럼 짧은 도입구면 그 구절을 뺀다.
 */
function closeLeadIn(text: string): string {
	if (!text.endsWith(':')) return text;
	const before = text.lastIndexOf('. ');
	const leadIn = text.length - before - 2;
	return before > 0 && leadIn < 60 ? text.slice(0, before + 1) : `${text.slice(0, -1)}.`;
}

/** 목록이나 표로만 된 덩어리. 한 줄로 이으면 읽을 수 없어서 요약에 붙이지 않는다. */
const isListOrTable = (block: string) => /^\s*(?:[-*+]\s|\d+[.)]\s|\|)/.test(block);

const sentenceCount = (text: string) => text.match(/[.!?](?=\s|$)/g)?.length ?? 0;

/**
 * 마크다운 본문에서 첫 문단을 평문으로 뽑는다. 출처는 대개 첫 문단에 무슨 취약점인지 적는다.
 * 첫 문단이 한 문장뿐이면 설명이 모자라므로 다음 문단까지 붙인다.
 * 제목 줄, 코드 블록, 이름만 적은 줄은 건너뛴다. 글자 수로 자르지 않아서 문장이 중간에 끊기지 않는다.
 */
export function excerpt(markdown: string, limit = PARAGRAPH_LIMIT): string {
	// 코드 표기 안의 글자(`<script>`, `__proto__`)는 마크다운이나 HTML로 읽지 않게 잠시 빼 둔다.
	const codes: string[] = [];
	const text = markdown
		.replace(/\r\n?/g, '\n')
		.replace(/```[\s\S]*?```/g, '\n\n')
		.replace(/`([^`\n]+)`/g, (_, code: string) => `\u0000${codes.push(code) - 1}\u0000`);
	const blocks = stripHtml(text)
		.split(/\n[ \t]*\n/)
		.map((block) => ({
			list: isListOrTable(block),
			text: toPlain(block).replace(/\u0000(\d+)\u0000/g, (_, index: string) => codes[Number(index)])
		}))
		.filter((block) => block.text);
	const prose = blocks.filter((block) => !block.list && !isFiller(block.text)).map((block) => block.text);
	const first = prose[0] ?? blocks[0]?.text ?? '';
	const parts = [first, ...(sentenceCount(first) <= 1 ? prose.slice(1, 2) : [])].map(closeLeadIn);
	return cutAtSentence(parts.join(' '), limit);
}
