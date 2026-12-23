import { githubHeaders, request } from './http.ts';

/** 제조사가 자기 GitHub 저장소에 올린 보안 공지. */
export type GithubAdvisory = {
	ghsa_id: string;
	cve_id: string | null;
	summary: string;
	description: string | null;
	severity: string | null;
	html_url: string;
	published_at: string;
	updated_at: string | null;
	withdrawn_at: string | null;
	cwe_ids?: string[] | null;
	cvss_severities?: Partial<
		Record<'cvss_v3' | 'cvss_v4', { vector_string: string | null } | null>
	> | null;
	vulnerabilities:
		| {
				package: { name: string | null } | null;
				vulnerable_version_range: string | null;
				/** 고친 버전. 사람이 적는 칸이라 여럿이거나 `>=1.2.3`이기도 하다. */
				patched_versions?: string | null;
		  }[]
		| null;
};

const NEXT = /<([^>]+)>;\s*rel="next"/;
const lists = new Map<string, Promise<GithubAdvisory[]>>();

async function load(repository: string): Promise<GithubAdvisory[]> {
	const all: GithubAdvisory[] = [];
	let url: string | undefined =
		`https://api.github.com/repos/${repository}/security-advisories?per_page=100`;
	while (url) {
		const response: Response = await request(url, { headers: githubHeaders });
		all.push(...((await response.json()) as GithubAdvisory[]));
		url = NEXT.exec(response.headers.get('link') ?? '')?.[1];
	}
	return all;
}

/** 저장소가 GitHub에 올린 보안 공지 전부. */
export function loadRepositoryAdvisories(repository: string): Promise<GithubAdvisory[]> {
	let loading = lists.get(repository);
	if (!loading) {
		loading = load(repository);
		lists.set(repository, loading);
	}
	return loading;
}
