import type { EcosystemId } from '#lib/data/types.ts';

/**
 * CVE 공식 기록의 affected 항목이 어느 패키지를 가리키는지 읽는다.
 * 패키지 주소(packageURL)나 저장소 주소와 패키지 이름(collectionURL, packageName)이 정확히 맞을 때만 그 패키지로 본다.
 * 제품 이름만 같은 것은 다른 제품일 수 있어 받지 않는다.
 */

export type PackageRef = { packageURL?: string; collectionURL?: string; packageName?: string };

/** 패키지 주소 규격(purl)의 종류 이름. https://github.com/package-url/purl-spec */
const PURL_TYPES: Partial<Record<EcosystemId, string>> = {
	npm: 'npm',
	maven: 'maven',
	pypi: 'pypi',
	packagist: 'composer',
	rubygems: 'gem',
	go: 'golang',
	crates: 'cargo',
	nuget: 'nuget'
};

const COLLECTION_HOSTS: Partial<Record<EcosystemId, string[]>> = {
	npm: ['registry.npmjs.org', 'npmjs.com'],
	maven: ['repo1.maven.org', 'repo.maven.apache.org', 'central.sonatype.com'],
	pypi: ['pypi.org'],
	packagist: ['packagist.org', 'repo.packagist.org'],
	rubygems: ['rubygems.org'],
	go: ['pkg.go.dev', 'proxy.golang.org'],
	crates: ['crates.io'],
	nuget: ['nuget.org', 'api.nuget.org']
};

/** 저장소가 같은 패키지로 치는 표기를 하나로 맞춘다. */
function canonical(ecosystem: EcosystemId, name: string): string {
	const lower = name.trim().toLowerCase();
	// PyPI는 -, _, . 을 같은 글자로 본다(PEP 503).
	if (ecosystem === 'pypi') return lower.replace(/[-_.]+/g, '-');
	// Maven은 설정에서 group:artifact로 적고, 패키지 주소에서는 group/artifact로 적는다.
	if (ecosystem === 'maven') return lower.replace('/', ':');
	return lower;
}

function decode(text: string): string {
	try {
		return decodeURIComponent(text);
	} catch {
		return text;
	}
}

/** `pkg:npm/%40angular/core@19.0.0?x=1` → 종류 npm, 이름 @angular/core. 버전과 뒤에 붙은 조건은 버린다. */
export function parsePackageUrl(url: string): { type: string; name: string } | undefined {
	const match = /^pkg:\/*([^/]+)\/([^?#]+)/i.exec(url.trim());
	if (!match) return undefined;
	const segments = match[2].split('/').filter(Boolean).map(decode);
	const last = segments.pop();
	if (!last) return undefined;
	// 버전은 마지막 조각 뒤에 @로 붙는다. npm의 @scope는 앞 조각이라 건드리지 않는다.
	const name = last.startsWith('@') ? last : last.split('@')[0];
	if (!name) return undefined;
	return { type: match[1].toLowerCase(), name: [...segments, name].join('/') };
}

function hostOf(url: string): string | undefined {
	try {
		return new URL(url).host.toLowerCase().replace(/^www\./, '');
	} catch {
		return undefined;
	}
}

/** affected 항목이 이 종류의 이 패키지를 가리키는지. */
export function refersToPackage(ref: PackageRef, ecosystem: EcosystemId, name: string): boolean {
	const wanted = canonical(ecosystem, name);
	if (ref.packageURL) {
		const parsed = parsePackageUrl(ref.packageURL);
		return (
			parsed !== undefined &&
			parsed.type === PURL_TYPES[ecosystem] &&
			canonical(ecosystem, parsed.name) === wanted
		);
	}
	if (!ref.collectionURL || !ref.packageName) return false;
	const host = hostOf(ref.collectionURL);
	return (
		host !== undefined &&
		(COLLECTION_HOSTS[ecosystem] ?? []).includes(host) &&
		canonical(ecosystem, ref.packageName) === wanted
	);
}

/**
 * 참고 링크에 이 패키지가 나오는지 가려낼 때 찾을 말. 기록을 받아 볼 후보를 줄이는 데만 쓴다.
 * 범위가 있는 npm 이름은 범위 이름으로 찾는다(@angular/core의 저장소는 angular/angular다).
 */
export function mentionTokens(ecosystem: EcosystemId, name: string): string[] {
	const lower = name.toLowerCase();
	if (ecosystem === 'npm' && lower.startsWith('@')) return [lower.slice(1).split('/')[0]];
	if (ecosystem === 'maven') return [lower.split(':').at(-1) ?? lower];
	if (ecosystem === 'packagist') return [lower, lower.split('/').at(-1) ?? lower];
	return [lower];
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 주소에 그 말이 낱말로 들어 있는지 보는 함수. `next`가 `nextcloud`에 걸리지 않게 앞뒤를 구분 글자로 막는다. */
export function mentionMatcher(ecosystem: EcosystemId, name: string): (url: string) => boolean {
	const pattern = new RegExp(
		`(^|[/@=:_-])(${mentionTokens(ecosystem, name).map(escapeRegExp).join('|')})($|[/@#?&._-])`
	);
	return (url) => pattern.test(url.toLowerCase());
}
