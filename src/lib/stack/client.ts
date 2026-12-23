import { asset, resolve } from '$app/paths';
import type { PackageData, Vulnerability } from '#lib/data/types.ts';
import { TRANSLATED_LOCALES, type Locale } from '#lib/i18n/locales.ts';
import type { TranslatedTexts } from '#lib/view/localize.ts';
import {
	readBomChecks,
	type BomChecksFile,
	type BomDetails,
	type BomVulnerabilities
} from './bom-checks.ts';
import { bomLine, readBom, type BomContents, type BomFile } from './bom.ts';
import type { StackCatalog } from './catalog.ts';
import { libraryKey, type Library, type LibraryCheck, type LibraryChecks } from './libraries.ts';
import type { StackData } from './report.ts';

/** 파일에 버전이 없는 의존성의 버전을 정하는 제품. */
const BOOT_SLUG = 'spring-boot';

/** 한꺼번에 받는 제품 수. 스택이 수십 개여도 브라우저의 연결을 다 차지하지 않게 한다. */
const PARALLEL = 8;

async function getJson<T>(url: string): Promise<T> {
	const response = await fetch(url);
	if (!response.ok) throw new Error(`${response.status} ${url}`);
	return response.json() as Promise<T>;
}

/** 한 번 받은 것은 다시 받지 않는다. 받지 못한 것은 다음에 다시 물어본다. */
function memoize<T>(load: (key: string) => Promise<T>): (key: string) => Promise<T> {
	const pending = new Map<string, Promise<T>>();
	return (key) => {
		const found = pending.get(key);
		if (found) return found;
		const started = load(key);
		pending.set(key, started);
		started.catch(() => pending.delete(key));
		return started;
	};
}

export type StackClient = ReturnType<typeof createStackClient>;

/** 점검에 필요한 제품의 데이터만 받는다. 화면 하나가 하나씩 만들어 쓴다. */
export function createStackClient(locale: Locale) {
	const catalog = memoize(() => getJson<StackCatalog>(resolve('/stack.json')));
	const readCatalog = () => catalog('');

	async function pathOf(slug: string): Promise<string> {
		const { products } = await readCatalog();
		const product = products.find((candidate) => candidate.slug === slug);
		if (!product) throw new Error(slug);
		return `${product.ecosystem}/${product.slug}.json`;
	}

	const urlOf = (path: string) => asset(`data/${path}` as Parameters<typeof asset>[0]);

	const product = memoize(async (slug) => getJson<PackageData>(urlOf(await pathOf(slug))));

	/** 취약점 제목과 요약의 번역. 없으면 원문을 보여주므로 실패해도 넘어간다. */
	const texts = memoize(async (slug): Promise<TranslatedTexts> => {
		if (!TRANSLATED_LOCALES.some((translated) => translated === locale)) return {};
		try {
			return await getJson<TranslatedTexts>(urlOf(`i18n/${locale}/${await pathOf(slug)}`));
		} catch {
			return {};
		}
	});

	async function products(slugs: string[]): Promise<StackData> {
		const { products: known } = await readCatalog();
		const listed = new Set(known.map(({ slug }) => slug));
		const queue = slugs.filter((slug) => listed.has(slug));
		const data = new Map<string, PackageData | 'failed'>();
		const work = async () => {
			for (let slug = queue.shift(); slug !== undefined; slug = queue.shift()) {
				data.set(slug, await product(slug).catch(() => 'failed' as const));
			}
		};
		await Promise.all(Array.from({ length: PARALLEL }, work));
		return data;
	}

	const bomFile = memoize((path) => getJson<BomFile>(urlOf(path)));
	const bomChecksFile = memoize((path) => getJson<BomChecksFile>(urlOf(path)));
	const bomVulnerabilities = memoize((slug) =>
		getJson<BomVulnerabilities>(urlOf(`boms/${slug}/checks/vulnerabilities.json`))
	);
	const bomDetails = memoize((path) => getJson<BomDetails>(urlOf(path)));

	/** 그 버전의 BOM이 정하는 의존성. 아직 수집하지 않은 버전이면 undefined다. */
	const bom = async (slug: string, version: string): Promise<BomContents | undefined> =>
		readBom(await bomFile(`boms/${slug}/${bomLine(version)}.json`), version);

	/** 그 버전이 든 계열의 의존성을 수집할 때 OSV에서 확인한 결과. */
	const bomChecks = async (slug: string, version: string): Promise<LibraryChecks> => {
		const [file, vulnerabilities] = await Promise.all([
			bomChecksFile(`boms/${slug}/checks/${bomLine(version)}.json`),
			bomVulnerabilities(slug)
		]);
		return readBomChecks(file, vulnerabilities);
	};

	/** 목록에 있는 취약점에 상세 글을 붙인다. name은 걸린 아티팩트다. */
	const bomVulnerability = async (
		slug: string,
		name: string,
		vulnerability: Vulnerability
	): Promise<Vulnerability> => {
		const details = await bomDetails(`boms/${slug}/checks/details/${name.split(':')[0]}.json`);
		const detail = details[name]?.[vulnerability.id];
		if (!detail) throw new Error(`${name} ${vulnerability.id}`);
		return { ...vulnerability, ...detail };
	};

	const bootBom = (version: string) => bom(BOOT_SLUG, version);

	/** 이름과 버전이 OSV로 나간다. 보내도 되는 것(StackItem의 send)만 넘긴다. */
	async function libraries(list: Library[]): Promise<LibraryChecks> {
		try {
			const { checkLibraries } = await import('./osv.ts');
			return await checkLibraries(list);
		} catch {
			const failed: LibraryCheck = { status: 'failed' };
			return new Map(list.map((library) => [libraryKey(library), failed]));
		}
	}

	return {
		catalog: readCatalog,
		product,
		products,
		texts,
		bom,
		bomChecks,
		bomVulnerability,
		bootBom,
		libraries
	};
}
