/** 한국어 문구. 다른 언어는 이 모양(Messages)을 그대로 채운다. */
export const ko = {
	site: {
		title: 'SETO: 버전별 취약점',
		description:
			'자주 쓰는 기술 스택의 버전마다 걸리는 취약점(CVE)과 심각도, 안전한 버전을 표로 확인합니다.',
		language: '화면 언어',
		ogImageAlt: 'SETO 로고: 초록 윗면의 상자'
	},
	common: {
		close: '닫기',
		open: '열기',
		all: '전체',
		reset: '검색과 필터 지우기',
		noKnown: '알려진 취약점 없음',
		scrollable: (label: string) => `${label}, 좌우로 스크롤할 수 있습니다`,
		count: (count: number) => `${count}건`,
		share: '공유',
		copied: '링크를 복사했습니다.',
		epssBelow: '0.1% 미만'
	},
	severity: {
		critical: 'Critical',
		high: 'High',
		moderate: 'Moderate',
		low: 'Low',
		unknown: '미분류',
		none: '없음'
	},
	roles: {
		frontend: '프론트엔드',
		backend: '백엔드',
		common: '공용',
		server: '데이터베이스·서버'
	},
	home: {
		heading: '버전별 취약점',
		lead: '자주 쓰는 기술 스택의 버전별 취약점 목록입니다.',
		search: '패키지명 또는 CVE 번호',
		role: '역할',
		allRoles: '모든 역할',
		language: '언어',
		allLanguages: '모든 언어',
		packages: '패키지',
		tableLabel: '패키지 목록',
		columns: {
			package: '패키지',
			latest: '최신 정식 버전',
			released: '출시일',
			status: '최신 버전 상태',
			recentDate: '최근 취약점 공개일',
			recent: '최근 취약점',
			total: '등록된 취약점'
		},
		latestAffected: '취약점 존재',
		empty: '조건에 맞는 패키지나 취약점이 없습니다.',
		moreIds: (count: number) => `외 ${count}건`
	},
	package: {
		title: (name: string) => `${name} 버전별 취약점 · SETO`,
		description: (name: string) =>
			`${name}의 버전마다 걸리는 취약점(CVE)과 심각도, CVSS, EPSS, 안전한 버전.`,
		latest: '최신 정식 버전',
		latestAffected: (severity: string, count: number) => `${severity} 포함 ${count}건`,
		total: '등록된 취약점 전체',
		viewOn: (registry: string) => `${registry}에서 보기`,
		vendorAdvisories: '제조사 보안 공지',
		status: { label: '알려진 취약점', affected: '있음', clean: '없음' },
		relatedNotice: (packages: number, vulnerabilities: number) =>
			`관련 패키지 ${packages}개에 따로 등록된 취약점이 ${vulnerabilities}건 있습니다.`,
		viewRelated: '관련 패키지 보기',
		versions: '버전',
		search: '버전 또는 CVE 번호',
		major: '메이저 버전',
		allMajors: '모든 메이저',
		prerelease: '프리릴리스',
		loading: '버전 목록을 불러오는 중입니다.',
		loadFailed: '버전 목록을 불러오지 못했습니다.',
		retry: '다시 시도',
		empty: '조건에 맞는 버전이 없습니다.',
		hints: {
			cvss: '심각도 점수(0~10)',
			epss: '30일 안에 공격에 쓰일 확률'
		},
		relatedColumn: '관련 패키지',
		relatedList: (name: string, version: string) => `${name} ${version} 관련 패키지`,
		relatedOpen: (version: string, count: number) => `${version} 관련 패키지 취약점 ${count}건 보기`,
		tableLabel: (name: string) => `${name} 버전별 취약점`,
		columns: {
			version: '버전',
			released: '출시일',
			severity: '최고 심각도',
			total: '전체',
			cvss: '최고 CVSS',
			epss: '최고 EPSS',
			safe: '안전한 버전'
		},
		openVersion: (version: string, count: number) => `${version} 취약점 ${count}건 보기`,
		noSafeInLine: '같은 메이저에 없음',
		saferLine: '상위 메이저',
		related: {
			title: '관련 패키지',
			lead: '같은 프로젝트에서 따로 배포하는 패키지입니다. 직접 또는 프레임워크를 통해 설치했다면 함께 확인하세요.',
			package: '패키지',
			status: '최신 버전 상태',
			total: '등록된 전체',
			latestAffected: (count: number) => `${count}건 해당`,
			open: (name: string, count: number) => `${name} 취약점 ${count}건 보기`
		}
	},
	dialog: {
		translation: { note: '기계 번역', showOriginal: '원문 보기', showTranslated: '번역 보기' },
		listOf: (name: string) => `${name} 목록`,
		known: (count: number) => `알려진 취약점 ${count}건`,
		registered: (count: number) => `지금까지 등록된 취약점 ${count}건`,
		safe: '안전한 버전',
		noSafeInLine: '같은 메이저에 안전한 버전 없음',
		saferLine: '상위 메이저',
		latestAffected: (version: string, count: number) => `최신 버전 ${version}에 ${count}건 해당`,
		latestClean: (version: string) => `최신 버전 ${version}에는 알려진 취약점 없음`,
		listLabel: '취약점 목록',
		severity: '심각도',
		published: '공개일',
		noScore: '점수 없음',
		topPercent: (percent: number) => `상위 ${percent}%`,
		affectedVersions: (name: string) => `${name}에서 영향받는 버전`,
		currentHere: (version: string) => `${version} 버전이 여기에 해당합니다`,
		patch: '패치',
		noPatch: '패치 없음',
		sources: '원문',
		links: {
			osv: 'OSV',
			ghsa: 'GitHub Advisory',
			nvd: 'NVD',
			nvdRanges: 'NVD (버전 범위 출처)',
			cve: 'CVE',
			vendor: '제조사 공지'
		},
		modified: (date: string) => `수정 ${date}`,
		kev: {
			title: '실제 공격에 쓰인 취약점',
			body: (date: string) =>
				`미국 CISA가 실제 공격에 쓰였다고 확인한 목록(KEV)에 ${date}에 올랐습니다.`,
			ransomware: '랜섬웨어 공격에 쓰인 것으로 알려져 있습니다.',
			tag: '실제 공격'
		},
		facts: {
			attack: '공격 조건',
			impact: '영향',
			weakness: '약점 유형',
			aliases: '다른 번호'
		},
		cvss: {
			vector: {
				network: '네트워크로 원격 공격',
				adjacent: '같은 네트워크에서 공격',
				local: '기기에 접근해야 공격',
				physical: '물리적으로 접근해야 공격'
			},
			complexity: { low: '공격이 쉬움', high: '공격 조건이 까다로움' },
			requirements: { none: '특별한 환경 필요 없음', present: '특정 환경에서만 공격 가능' },
			privileges: { none: '권한 필요 없음', low: '일반 사용자 권한 필요', high: '관리자 권한 필요' },
			interaction: {
				none: '사용자 조작 필요 없음',
				required: '사용자 조작 필요',
				passive: '사용자 조작 필요',
				active: '사용자의 적극적인 조작 필요'
			},
			impact: { confidentiality: '기밀성', integrity: '무결성', availability: '가용성' },
			level: { high: '높음', low: '낮음', none: '없음' },
			basis: (version: string) => `CVSS ${version} 벡터 기준`
		},
		references: {
			title: '참고 자료',
			kinds: {
				fix: '패치',
				release: '릴리스 노트',
				advisory: '보안 공지',
				report: '제보',
				article: '글',
				other: '참고'
			}
		}
	},
	range: {
		from: (version: string) => `${version} 이상`,
		before: (version: string) => `${version} 미만`,
		upTo: (version: string) => `${version} 이하`,
		join: (from: string, to: string) => `${from} ${to}`,
		all: '모든 버전',
		more: (count: number) => `외 ${count}개`
	},
	footer: {
		credits: '데이터 출처',
		cveRecords: 'CVE 공식 기록'
	},
	error: {
		notFound: { title: '페이지를 찾을 수 없습니다', message: '주소가 바뀌었거나 없는 페이지입니다.' },
		failed: { title: '문제가 생겼습니다', message: '잠시 뒤 다시 시도해 주세요.' },
		home: '기술 스택 목록으로'
	},
	root: {
		choose: '언어를 고르세요'
	}
};

export type Messages = typeof ko;
