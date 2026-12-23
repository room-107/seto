import type { VersionScheme } from '#lib/versions/scheme.ts';
import { fetchRecord } from './cve-list.ts';
import { loadRepositoryAdvisories, type GithubAdvisory } from './github-advisories.ts';
import { plainVersions, type VendorStatement, type VendorStatements } from './vendor-statement.ts';
import { fromGithubAdvisory } from './vendor-supplement.ts';

/**
 * RabbitMQ의 보안 공지(GitHub 저장소). 패키지 칸에 서버 이름을 여러 가지로 적거나 같이 배포하는
 * 구성 요소(amqp10_client)를 적는데, 모두 서버의 버전 번호를 쓴다. 이 저장소에는 서버의 공지만 올라온다.
 */

const REPOSITORY = 'rabbitmq/rabbitmq-server';
const PACKAGE = 'rabbitmq-server';
const GHSA = /GHSA(?:-[a-z0-9]{4}){3}/g;

/** 공지 하나의 범위. cves는 CVE 번호를 적지 않은 공지에 다른 기관이 붙인 번호다. */
export function readRabbitmqAdvisory(
	advisory: GithubAdvisory,
	cves: string[],
	scheme: VersionScheme
): VendorStatement[] {
	const { ghsa_id, cve_id, html_url, published_at } = advisory;
	const entries = advisory.vulnerabilities ?? [];
	const standalone = fromGithubAdvisory(
		{
			...advisory,
			vulnerabilities: entries.map((entry) => ({ ...entry, package: { name: PACKAGE } }))
		},
		PACKAGE,
		scheme
	);
	const ids = cve_id ? [cve_id] : cves.length ? cves : [ghsa_id];
	const fixed = entries.flatMap(({ patched_versions }) => patched_versions?.match(/\d+(?:\.\d+)+/g) ?? []);
	// 거둬들인 공지는 해당하는 버전이 없다는 뜻이다.
	const unread = standalone || advisory.withdrawn_at ? undefined : '공지의 버전 범위를 읽을 수 없다';
	return ids.map((id) => ({
		id,
		aliases: id === ghsa_id ? [] : [ghsa_id],
		url: html_url,
		published: published_at.slice(0, 10),
		intervals: standalone?.intervals ?? [],
		fixed: [...new Set(fixed)].sort(plainVersions.compare),
		...(unread ? { unread } : {}),
		...(standalone && id === ghsa_id ? { standalone } : {})
	}));
}

/** 다른 기관(VulnCheck)이 번호를 낸 공지. 그 CVE 기록의 참고 링크에 공지 번호가 있다. */
async function assignedCves(ids: string[]): Promise<Map<string, string[]>> {
	const assigned = new Map<string, string[]>();
	await Promise.all(
		ids.map(async (id) => {
			const references = (await fetchRecord(id))?.containers.cna.references ?? [];
			for (const ghsa of new Set(references.flatMap(({ url }) => url.match(GHSA) ?? []))) {
				assigned.set(ghsa, [...(assigned.get(ghsa) ?? []), id]);
			}
		})
	);
	return assigned;
}

/** ids는 NVD에서 찾은 RabbitMQ의 CVE다. */
export async function loadRabbitmqAdvisories(
	ids: string[],
	scheme: VersionScheme
): Promise<VendorStatements> {
	const assigned = await assignedCves(ids);
	const statements = new Map<string, VendorStatement>();
	for (const advisory of await loadRepositoryAdvisories(REPOSITORY)) {
		const cves = assigned.get(advisory.ghsa_id) ?? [];
		for (const statement of readRabbitmqAdvisory(advisory, cves, scheme)) {
			const known = statements.get(statement.id);
			statements.set(
				statement.id,
				known
					? {
							...known,
							aliases: [...known.aliases, ...statement.aliases],
							intervals: [...known.intervals, ...statement.intervals],
							fixed: [...known.fixed, ...statement.fixed],
							unread: known.unread ?? statement.unread
						}
					: statement
			);
		}
	}
	if (![...statements.values()].some(({ intervals }) => intervals.length)) {
		throw new Error('RabbitMQ 공지에서 해당 버전을 읽지 못했다');
	}
	return statements;
}
