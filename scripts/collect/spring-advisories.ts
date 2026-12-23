import { requestJson } from './http.ts';

/**
 * spring.io의 보안 공지. 사이트가 화면을 그릴 때 쓰는 JSON을 읽는다. 공지마다 해당하는 Maven 모듈과
 * 범위가 적혀 있다. CVE 기록에는 제품 이름만 있고 모듈이 없다.
 */

const PAGE_DATA = 'https://spring.io/page-data/security';

type Range = {
	introduced?: string;
	'last-affected'?: string;
	/** 고친 버전. enterprise는 유료 지원 고객만 받는다. */
	fixes?: { version: string; availability?: string }[];
	/** 범위마다 모듈이 다를 때만 있다. */
	artifacts?: string[];
};

export type SpringAdvisory = {
	id: string;
	project: string;
	severity: string;
	/** YYYY-MM-DD */
	published: string;
	artifacts: string[];
	versions: Range[];
};

type ListPage = {
	result: {
		data: {
			cves: {
				nodes: {
					fields: {
						slug: string;
						severity: string;
						publishedAt: string;
						project: string;
						affected: string | null;
					};
				}[];
			};
		};
	};
};

type CvePage = {
	result: {
		data: {
			page: {
				fields: { title: string; cvssVector: string | null; cvssVersion: string | null };
				html: string;
			};
		};
	};
};

/** `December 17, 2026`은 시간대 없는 날짜다. UTC로 읽어 하루가 밀리지 않게 한다. */
const isoDate = (text: string) => new Date(`${text} UTC`).toISOString().slice(0, 10);

export function parseSpringAdvisories(page: ListPage): SpringAdvisory[] {
	return page.result.data.cves.nodes
		.filter(({ fields }) => /^cve-\d{4}-\d+$/.test(fields.slug))
		.map(({ fields }) => {
			const { artifacts = [], versions = [] } = JSON.parse(fields.affected ?? '{}') as Partial<
				Pick<SpringAdvisory, 'artifacts' | 'versions'>
			>;
			return {
				id: fields.slug.toUpperCase(),
				project: fields.project,
				severity: fields.severity,
				published: isoDate(fields.publishedAt),
				artifacts,
				versions
			};
		});
}

let loading: Promise<SpringAdvisory[]> | undefined;

export function loadSpringAdvisories(): Promise<SpringAdvisory[]> {
	loading ??= requestJson<ListPage>(`${PAGE_DATA}/page-data.json`).then((page) => {
		const advisories = parseSpringAdvisories(page);
		if (!advisories.length) throw new Error('spring.io에서 보안 공지를 찾지 못했다');
		return advisories;
	});
	return loading;
}

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', quot: '"', amp: '&', '#39': "'" };

/** 공지 본문의 HTML을 요약 함수(excerpt)가 읽는 문단으로 바꾼다. */
export const paragraphs = (html: string) =>
	html
		.replace(/<\/(?:p|ul|ol|h\d)>/g, '\n\n')
		.replace(/<\/?code>/g, '`')
		.replace(/<li>/g, '\n- ')
		.replace(/<[^>]+>/g, '')
		.replace(/&(lt|gt|quot|amp|#39);/g, (_, name: string) => ENTITIES[name]);

export type SpringText = { title: string; description: string; vector?: string };

const texts = new Map<string, Promise<SpringText>>();

/** 공지 한 건의 제목과 설명, CVSS. */
export function loadSpringText(id: string): Promise<SpringText> {
	let text = texts.get(id);
	if (!text) {
		text = requestJson<CvePage>(`${PAGE_DATA}/${id.toLowerCase()}/page-data.json`).then((page) => {
			const { fields, html } = page.result.data.page;
			return {
				title: fields.title,
				description: paragraphs(html),
				vector: fields.cvssVector
					? `CVSS:${fields.cvssVersion ?? '3.1'}/${fields.cvssVector.replace(/^CVSS:[\d.]+\//, '')}`
					: undefined
			};
		});
		texts.set(id, text);
	}
	return text;
}
