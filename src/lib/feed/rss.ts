/** RSS 2.0 문서. 내용이 같으면 글자까지 같아서, 바뀌지 않은 피드는 다시 올리지 않는다. */
export type RssItem = {
	title: string;
	link: string;
	/** 다시 만들어도 같은 값. 주소가 아니다. */
	guid: string;
	/** ISO 8601. 없으면 날짜를 적지 않는다. */
	date?: string;
	paragraphs: string[];
};

export type RssChannel = {
	title: string;
	description: string;
	link: string;
	/** 이 피드의 주소. */
	self: string;
	language: string;
	items: RssItem[];
};

/** XML 1.0에 넣을 수 없는 제어 문자. 출처의 설명에 섞여 있으면 문서 전체를 읽지 못한다. */
const FORBIDDEN = /[^\t\n\r\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;

const escape = (text: string) =>
	text
		.replace(FORBIDDEN, '')
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');

function toItem({ title, link, guid, date, paragraphs }: RssItem): string {
	// 본문은 HTML이다. 글 안의 꺾쇠를 먼저 바꾸고, 태그째 다시 XML 글자로 바꾼다.
	const html = paragraphs.map((text) => `<p>${escape(text)}</p>`).join('');
	return [
		'<item>',
		`<title>${escape(title)}</title>`,
		`<link>${escape(link)}</link>`,
		`<guid isPermaLink="false">${escape(guid)}</guid>`,
		...(date ? [`<pubDate>${new Date(date).toUTCString()}</pubDate>`] : []),
		`<description>${escape(html)}</description>`,
		'</item>'
	].join('\n');
}

export function toRss(channel: RssChannel): string {
	return [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
		'<channel>',
		`<title>${escape(channel.title)}</title>`,
		`<link>${escape(channel.link)}</link>`,
		`<atom:link href="${escape(channel.self)}" rel="self" type="application/rss+xml"/>`,
		`<description>${escape(channel.description)}</description>`,
		`<language>${channel.language}</language>`,
		...channel.items.map(toItem),
		'</channel>',
		'</rss>',
		''
	].join('\n');
}
