/** 번역 결과 검사. 구조가 틀리면 받지 않고, 나머지는 사람이 볼 수 있게 경고로 모은다. */
import type { SourceText, TargetLanguage } from './shared.ts';

const IDS = /\b(?:CVE-\d{4}-\d+|GHSA(?:-[0-9a-z]{4}){3}|CWE-\d+)\b/g;
const VERSIONS = /(?<![\w.])\d+\.\d+(?:\.\d+)+(?:[-.][0-9A-Za-z]+)*/g;
const ENGLISH_PROSE = /\b[a-z]{3,} [a-z]{3,}\b/;

type LanguageRules = {
	/** 번역문이면 들어 있어야 하는 글자. */
	script: RegExp;
	/** 지시문이 쓰지 말라고 한 영어 직역 표현. */
	literal: RegExp;
	/** 제목은 명사로 끝낸다. 이렇게 끝나면 문장이다. */
	titleEnding: RegExp;
};

const RULES: Record<TargetLanguage, LanguageRules> = {
	ko: {
		script: /[가-힣]/,
		literal: /이로 인해|로 인해|로 인하여|에 의해|[을를] 통해|[을를] 통하여|에 대해|에 관해/g,
		titleEnding: /(?:됨|가능|수 있음)$/
	},
	ja: {
		script: /[ぁ-んァ-ヶ一-龠]/,
		literal: /することができ|することが可能|ことによって|によって引き起こされ/g,
		titleEnding: /(?:ます|です|される|できる|する)$/
	}
};

export type Translated = { id: string; title: string; summary: string };

/** 묶음이 입력과 같은 항목을 같은 순서로 담고 있는지 본다. 틀리면 묶음째로 받지 않는다. */
export function checkChunk(source: SourceText[], translated: unknown): string | undefined {
	if (!Array.isArray(translated)) return '배열이 아니다';
	if (translated.length !== source.length) {
		return `항목 수가 다르다(입력 ${source.length}, 결과 ${translated.length})`;
	}
	const at = source.findIndex((text, index) => (translated[index] as Translated)?.id !== text.id);
	return at < 0 ? undefined : `${at}번째 id가 다르다(${source[at].id})`;
}

/** 받을 수 없는 번역이면 이유를 돌려준다. */
export function rejectReason(
	source: SourceText,
	translated: Translated,
	language: TargetLanguage
): string | undefined {
	for (const field of ['title', 'summary'] as const) {
		const text = translated[field];
		if (typeof text !== 'string') return `${field}: 글이 아니다`;
		if (source[field] && !text.trim()) return `${field}: 비어 있다`;
		if (ENGLISH_PROSE.test(source[field]) && !RULES[language].script.test(text)) {
			return `${field}: 번역되지 않았다`;
		}
	}
	return undefined;
}

/** 받기는 하지만 한 번 볼 만한 점. 번호와 버전이 빠졌거나 직역 표현이 남은 경우다. */
export function warnings(
	source: SourceText,
	translated: Translated,
	language: TargetLanguage
): string[] {
	const rules = RULES[language];
	const found: string[] = [];
	for (const field of ['title', 'summary'] as const) {
		for (const [pattern, label] of [
			[IDS, '번호'],
			[VERSIONS, '버전']
		] as const) {
			const missing = [...new Set(source[field].match(pattern))].filter(
				(token) => !translated[field].includes(token)
			);
			if (missing.length) found.push(`${field}: ${label} 빠짐 ${missing.join(', ')}`);
		}
	}
	const literal = [...new Set(translated.summary.match(rules.literal))];
	if (literal.length) found.push(`summary: 직역 표현 ${literal.join(', ')}`);
	if (!/[.!?]$/.test(source.title.trim()) && rules.titleEnding.test(translated.title.trim())) {
		found.push('title: 명사로 끝나지 않는다');
	}
	return found;
}
