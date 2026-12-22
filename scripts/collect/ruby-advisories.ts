import type { VersionScheme } from '#lib/versions/scheme.ts';
import { request } from './http.ts';

/**
 * ruby-advisory-db의 rubies/ruby: Ruby 본체에 해당하는 취약점 목록. bundler-audit이 쓰는 자료다.
 * Ruby에 같이 든 기본 라이브러리(resolv, uri, rexml)의 취약점도 Ruby 버전으로 적혀 있다.
 * CVE 기록에는 그 라이브러리 이름으로만 올라 있어서, Ruby의 범위는 이 목록에서 얻는다.
 * 항목마다 고친 버전(patched_versions)과 처음부터 해당 없는 버전(unaffected_versions)이 있고,
 * 어느 쪽에도 들지 않는 버전이 영향받는다.
 */

const REPOSITORY = 'rubysec/ruby-advisory-db';
const FOLDER = 'rubies/ruby';

export type RubyAdvisory = {
	/** CVE가 있으면 CVE, 없으면 GHSA 번호. */
	id: string;
	aliases: string[];
	title: string;
	description?: string;
	date: string;
	url?: string;
	cvss?: number;
	patched: string[];
	unaffected: string[];
};

/** 목록이 쓰는 YAML만 읽는다: `key: 값`, `key: |` 뒤의 들여쓴 글, `key:` 뒤의 `- 항목` 목록. */
export function parseAdvisory(yaml: string): RubyAdvisory | undefined {
	const scalars: Record<string, string> = {};
	const lists: Record<string, string[]> = {};
	let key = '';
	let mode: 'scalar' | 'block' | 'list' = 'scalar';
	for (const line of yaml.split('\n')) {
		const top = /^([a-z_0-9]+):\s*(.*)$/.exec(line);
		if (top) {
			key = top[1];
			const value = top[2].trim();
			mode = value === '' ? 'list' : /^[|>][+-]?$/.test(value) ? 'block' : 'scalar';
			if (mode === 'scalar') scalars[key] = value.replace(/^["']|["']$/g, '');
			if (mode === 'block') scalars[key] = '';
			if (mode === 'list') lists[key] = [];
		} else if (mode === 'block') {
			scalars[key] += `${line.replace(/^ {1,2}/, '')}\n`;
		} else if (mode === 'list') {
			const item = /^\s*-\s*(.+)$/.exec(line)?.[1].trim().replace(/^["']|["']$/g, '');
			if (item) lists[key].push(item);
		}
	}
	const cve = scalars.cve ? `CVE-${scalars.cve}` : undefined;
	const ghsa = scalars.ghsa ? `GHSA-${scalars.ghsa}` : undefined;
	const id = cve ?? ghsa;
	if (!id || !scalars.title) return undefined;
	const score = Number(scalars.cvss_v4 ?? scalars.cvss_v3);
	return {
		id,
		aliases: cve && ghsa ? [ghsa] : [],
		title: scalars.title,
		description: scalars.description?.trim() || undefined,
		date: scalars.date ?? '',
		url: scalars.url,
		cvss: Number.isFinite(score) && score > 0 ? score : undefined,
		patched: lists.patched_versions ?? [],
		unaffected: lists.unaffected_versions ?? []
	};
}

/** `~> 3.1.4`, `>= 3.2.2`, `< 2.7.0`처럼 RubyGems 방식으로 적은 조건. 쉼표로 이으면 모두 맞아야 한다. */
export function meetsRequirement(version: string, requirement: string, scheme: VersionScheme): boolean {
	return requirement.split(',').every((part) => {
		const [, operator = '=', raw] = /^\s*(~>|>=|<=|>|<|=)?\s*(\S+)\s*$/.exec(part) ?? [];
		// `2.6.0-preview1`, `1.9.3.p551`처럼 뒤에 붙은 표시는 떼고 숫자만 본다.
		const digits = /^\d+(?:\.\d+)*/.exec(raw ?? '')?.[0];
		const target = digits ? scheme.normalize(digits) : undefined;
		if (!target) return false;
		const order = scheme.compare(version, target);
		if (operator === '~>') {
			// 마지막 자리만 올라갈 수 있다. ~> 3.1.4는 3.1.4 이상 3.2 미만이다.
			const prefix = target.split('.').slice(0, -1);
			return order >= 0 && version.split('.').slice(0, prefix.length).join('.') === prefix.join('.');
		}
		// 시험판보다 높다는 조건(> 2.6.0-preview1)은 그 정식 버전부터 맞는다.
		if (operator === '>' && digits !== raw) return order >= 0;
		return { '>=': order >= 0, '<=': order <= 0, '>': order > 0, '<': order < 0, '=': order === 0 }[
			operator
		] as boolean;
	});
}

export function isRubyAffected(version: string, advisory: RubyAdvisory, scheme: VersionScheme): boolean {
	return ![...advisory.patched, ...advisory.unaffected].some((requirement) =>
		meetsRequirement(version, requirement, scheme)
	);
}

const githubHeaders = {
	accept: 'application/vnd.github+json',
	...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {})
};

let loading: Promise<RubyAdvisory[]> | undefined;

export function loadRubyAdvisories(): Promise<RubyAdvisory[]> {
	loading ??= (async () => {
		const listing = await request(`https://api.github.com/repos/${REPOSITORY}/contents/${FOLDER}`, {
			headers: githubHeaders
		});
		const files = (await listing.json()) as { path: string }[];
		const yamls = await Promise.all(
			files.map(async (file) =>
				(await request(`https://raw.githubusercontent.com/${REPOSITORY}/master/${file.path}`)).text()
			)
		);
		return yamls.map(parseAdvisory).filter((advisory) => advisory !== undefined);
	})();
	return loading;
}
