import type { LanguageId, RoleId } from '#lib/roles.ts';
import type { SeverityLevel } from '#lib/severity.ts';

/** 수집 결과의 공통 형식. 화면은 종류(npm, Maven 등)를 모르고 이 형식만 읽는다. */

export type EcosystemId =
	| 'npm'
	| 'maven'
	| 'pypi'
	| 'db'
	| 'packagist'
	| 'rubygems'
	| 'go'
	| 'crates'
	| 'nuget';

export type KnownSeverity = Exclude<SeverityLevel, 'none'>;

/** 영향 범위 하나. introduced가 없으면 처음부터, 위쪽 경계가 없으면 끝까지다. */
export type Interval = {
	introduced?: string;
	/** 고쳐진 버전. 이 버전부터 영향이 없다. */
	fixed?: string;
	/** 패치 없이 알려진 상한(미만). */
	before?: string;
	/** 영향받는 마지막 버전(이하). */
	lastAffected?: string;
};

/** 원문 링크. 이름은 화면에서 언어에 맞게 붙인다. nvdRanges는 버전 범위를 NVD에서 가져왔다는 뜻이다. */
export type LinkKind = 'osv' | 'ghsa' | 'nvd' | 'nvdRanges' | 'cve' | 'vendor';

export type SourceLink = { kind: LinkKind; url: string };

/** 원문 말고 더 읽을거리. 종류 이름은 화면에서 붙인다. */
export type ReferenceKind = 'fix' | 'release' | 'advisory' | 'report' | 'article' | 'other';

export type Reference = { kind: ReferenceKind; url: string };

/** 약점 유형(CWE). 이름은 MITRE 목록에 있을 때만 있다. */
export type Weakness = { id: string; name?: string };

/** CISA가 실제 공격에 쓰였다고 확인한 목록(KEV)에 오른 정보. */
export type KnownExploited = { added: string; ransomware: boolean };

export type Vulnerability = {
	/** 화면에 적는 번호. CVE가 있으면 CVE, 없으면 원래 ID. */
	id: string;
	/** 출처의 ID. OSV는 보통 GHSA다. */
	sourceId: string;
	/** 같은 취약점의 다른 번호. 검색에 쓴다. */
	aliases: string[];
	title: string;
	summary?: string;
	severity: KnownSeverity;
	/** vector가 있으면 화면에서 공격 조건을 풀어 쓴다. */
	cvss?: { score: number; version: string; vector?: string };
	epss?: { probability: number; percentile: number };
	published: string;
	/** 출처가 이 기록을 마지막으로 고친 날. */
	modified?: string;
	weaknesses?: Weakness[];
	kev?: KnownExploited;
	references?: Reference[];
	intervals: Interval[];
	/** 범위 없이 낱개로 적힌 버전. */
	exact?: string[];
	links: SourceLink[];
	/** 화면이 제목과 요약을 번역문으로 바꿔 끼웠을 때의 원문. 수집 데이터에는 없다. */
	original?: { title: string; summary?: string };
	/**
	 * 본체를 설치하면 같이 설치되는 패키지(PackageData.bundled)의 취약점이면 그 패키지 이름.
	 * intervals와 exact는 그 패키지의 버전이다.
	 */
	package?: string;
	/** 제조사 공지가 출처보다 넓게 적어 더한 범위. intervals에도 들어 있고, 덮인 출처의 범위는 뺐다. */
	widened?: Interval[];
	/**
	 * 출처(OSV, GitHub Advisory Database)가 아직 검토하지 않아 CVE 공식 기록이나 제조사 공지의 범위를 그대로 옮긴 취약점.
	 * 출처가 등록하면 이 표시 없이 출처의 범위로 바뀐다.
	 */
	unreviewed?: true;
};

export type VersionEntry = {
	version: string;
	released: string;
	prerelease?: true;
	/** 메이저 필터에 쓰는 계열. npm은 메이저 번호다. */
	line: string;
	/** vulnerabilities 배열의 위치. */
	vulns: number[];
	/**
	 * 이 버전의 계열이 지원 종료된 날. 날짜를 모르면 true다. 언어와 서버에만 있다.
	 * 제조사가 그 뒤에 나온 취약점을 이 계열에 대해 평가하지 않으므로, 표에 없어도 영향받을 수 있다.
	 */
	eol?: string | true;
	/** 배포자가 쓰지 말라고 거둬들인 버전(npm deprecated, PyPI yanked, Go retract). 권장 버전으로 고르지 않는다. */
	withdrawn?: true;
	/** 권장 버전. 같은 계열에서 알려진 취약점이 없는 가장 새로운 상위 정식 버전(judge/safe.ts). */
	safe?: string;
	/** 같은 계열에 없을 때, 가장 가까운 위 계열에서 같은 방법으로 고른 권장 버전. */
	saferLine?: string;
	/**
	 * 같은 번호로 함께 배포되는 관련 패키지(RelatedPackage.lockstep)에서 이 버전에 걸린 취약점.
	 * 관련 패키지 이름마다 그 패키지 vulnerabilities 배열의 위치다. 본체 건수에는 넣지 않는다.
	 * 빈 배열은 그 버전이 배포됐지만 알려진 취약점이 없음을 뜻한다.
	 */
	related?: Record<string, number[]>;
};

export type RelatedPackage = {
	name: string;
	latest?: string;
	/** 최신 버전에 해당하는 건수. */
	latestCount: number;
	/** 본체와 같은 번호로 함께 배포된다. 버전 표에 같은 번호 줄의 건수를 따로 적는다. */
	lockstep?: true;
	vulnerabilities: Vulnerability[];
};

export type PackageData = {
	ecosystem: EcosystemId;
	slug: string;
	name: string;
	/** 최신순. */
	versions: VersionEntry[];
	/** vulns와 건수에 포함한 기본 구성 패키지 이름. 본체 이름은 따로 둔다. */
	bundled?: string[];
	vulnerabilities: Vulnerability[];
	related: RelatedPackage[];
};

export type AdvisoryScope =
	| 'mysql-server'
	| 'redis-server'
	| 'mariadb-server'
	| 'oracle-database'
	| 'kafka-server'
	| 'rabbitmq-server';

export type PackageSummary = {
	ecosystem: EcosystemId;
	slug: string;
	name: string;
	role: RoleId;
	/** 언어 런타임처럼 저장소 종류로 언어를 알 수 없는 대상의 언어. */
	language?: LanguageId;
	icon?: string;
	latest: string;
	latestReleased: string;
	latestSeverity: SeverityLevel;
	latestCount: number;
	total: number;
	stableCount: number;
	prereleaseCount: number;
	recent?: { id: string; published: string };
	/** 취약점마다 [표시 번호, 다른 번호...]. 메인 화면의 CVE 검색에 쓴다. */
	ids: string[][];
	related: { count: number; vulnerabilities: number };
	/**
	 * 화면 이름이 저장소의 이름과 다를 때, 이 줄이 다루는 저장소의 패키지 이름.
	 * 본체가 맨 앞이고, 선택 모듈 이름도 검색할 수 있게 포함한다.
	 */
	packages?: string[];
	/** 버전마다 함께 쓰는 라이브러리의 버전을 정하는 제품. 의존성 화면이 있다(static/data/boms). */
	bom?: true;
	/** 별도로 공개 범위를 밝혀야 하는 제품. */
	advisoryScope?: AdvisoryScope;
	/** 패키지 저장소의 페이지. 데이터베이스는 제조사 보안 공지다. */
	registryUrl: string;
};

/** 화면에 넘기는 로고. 경로는 SVG 파일(/icons.svg나 /icons/이름.svg)에 있고 여기에는 위치만 적는다. */
export type BrandIconRef = { hex: string; darkGlyph?: boolean; href: string };

/** 메인 목록이 받는 요약. 취약점 번호(ids)는 따로 받는다(IdIndex). */
export type PackageListItem = Omit<PackageSummary, 'ids'>;

/** 패키지 주소 이름마다 [표시 번호, 다른 번호...]. 메인에서 번호로 찾을 때만 받는다. */
export type IdIndex = Record<string, string[][]>;

export type BrandIconData = { hex: string; path: string; darkGlyph?: boolean };

export type SiteIndex = {
	/** 마지막으로 수집한 시각(ISO 8601). */
	updatedAt?: string;
	packages: PackageSummary[];
	icons: Record<string, BrandIconData>;
};
