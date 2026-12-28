/** 버전 뒤에 붙는 조사. 읽는 소리에 받침이 있으면(영, 삼, 육, m, n) '으로'다. */
const ro = (text: string) => (/[036mn]$/i.test(text) ? '으로' : '로');

/** 패키지 화면의 설명문에 들어가는 값. */
export type DescriptionValues = {
	name: string;
	latest: string;
	status: string;
	total: number;
	baseOnly: boolean;
	recent?: { id: string; published: string };
};

/** 한국어 문구. 다른 언어는 이 모양(Messages)을 그대로 채운다. */
export const ko = {
	site: {
		title: 'SETO: 버전별 취약점',
		description:
			'자주 사용하는 기술 스택의 버전마다 걸리는 취약점(CVE)과 심각도, 권장 버전을 표로 확인합니다.',
		language: '화면 언어',
		theme: '화면 테마',
		themes: { system: '시스템 설정', light: '라이트', dark: '다크' },
		ogImageAlt: 'SETO 로고: 초록 윗면의 상자'
	},
	common: {
		close: '닫기',
		open: '열기',
		all: '전체',
		reset: '검색과 필터 지우기',
		noKnown: '알려진 취약점 없음',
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
		database: '데이터베이스',
		infra: '인프라',
		runtime: '언어·런타임',
		mobile: '모바일',
		desktop: '데스크톱'
	},
	home: {
		heading: '버전별 취약점',
		lead: '자주 사용하는 기술 스택의 버전별 취약점 목록입니다.',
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
			released: '최신 버전 출시일',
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
		title: (name: string) => `${name} 버전별 취약점(CVE) · SETO`,
		/** status는 최신 정식 버전의 상태다. baseOnly면 건수가 기본 구성만 센 것이다. */
		description: ({ name, latest, status, total, baseOnly, recent }: DescriptionValues) => {
			const scope = baseOnly ? '기본 구성의 ' : '';
			const registered = baseOnly ? '기본 구성에 등록된 취약점' : '등록된 취약점';
			return [
				`${name} ${latest}(최신 정식 버전): ${scope}${status}.`,
				total
					? `${registered} ${total}건의 버전별 심각도, CVSS, EPSS와 권장 버전.`
					: `${registered}은 없습니다.`,
				recent && `최근 공개: ${recent.id}(${recent.published}).`
			]
				.filter(Boolean)
				.join(' ');
		},
		recent: '최근 공개된 취약점',
		nearby: '같은 분야 패키지',
		latest: '최신 정식 버전',
		latestAffected: (severity: string, count: number) => `${severity} 포함 ${count}건`,
		total: '등록된 취약점 전체',
		viewOn: (registry: string) => `${registry}에서 보기`,
		vendorAdvisories: '제조사 보안 공지',
		advisoryScope: {
			'mysql-server': 'MySQL Server 자체만 집계합니다. 함께 배포되는 외부 라이브러리와 별도 제품은 포함하지 않습니다.',
			'redis-server': 'Redis 서버만 집계합니다. RedisBloom, RedisTimeSeries 등 선택 모듈은 포함하지 않습니다.',
			'mariadb-server': 'MariaDB Community Server의 공식 목록을 기준으로, 수정 버전이 확인된 계열의 이전 버전을 집계합니다.',
			'oracle-database': '출시일을 확인한 Oracle Database RU만 표시합니다. 최근 3개 연도의 Database Server 보안 공지를 집계합니다.',
			'kafka-server': 'Kafka 서버와 Kafka Connect를 집계합니다. 클라이언트나 Kafka Streams에만 해당하는 취약점은 포함하지 않습니다.',
			'rabbitmq-server': 'RabbitMQ 서버를 집계합니다. 유료 고객에게만 배포한 수정 버전은 패치로 표시하지 않습니다.'
		},
		status: { label: '알려진 취약점', affected: '있음', clean: '없음' },
		viewRelated: '관련 패키지 보기',
		scope: {
			label: '집계 범위',
			base: '기본 구성',
			baseStatus: '기본 구성의 알려진 취약점',
			baseTotal: '기본 구성에 등록된 취약점',
			optional: '선택 모듈',
			view: '구성 보기',
			baseHelp: '버전 표의 기본 구성 건수에 포함합니다.',
			optionalHelp: '같은 버전으로 배포되지만 기본 구성 건수에는 넣지 않습니다.',
			more: (names: string, remaining: number) => `${names} 외 ${remaining}개`,
			moduleCount: (name: string, count: number) => `${name} (${count}건)`
		},
		versions: '버전',
		search: '버전 또는 CVE 번호',
		major: '메이저 버전',
		allMajors: '모든 메이저',
		show: '표시',
		prerelease: '프리릴리스',
		eol: {
			label: '지원 종료',
			show: (count: number) => `지원 종료 버전 ${count}개 보기`
		},
		loading: '버전 목록을 불러오는 중입니다.',
		loadFailed: '버전 목록을 불러오지 못했습니다.',
		retry: '다시 시도',
		empty: '조건에 맞는 버전이 없습니다.',
		hints: {
			cvss: '심각도 점수(0~10)',
			epss: '30일 안에 공격에 쓰일 확률',
			safe: {
				major: () => '같은 메이저에서 알려진 취약점이 없는 가장 새로운 정식 버전',
				line: (line: string) => `같은 계열(예: ${line})에서 알려진 취약점이 없는 가장 새로운 정식 버전`
			}
		},
		relatedList: (name: string, version: string) => `${name} ${version} 선택 모듈`,
		relatedOpen: (version: string, count: number) => `${version} 선택 모듈 취약점 ${count}건 보기`,
		tableLabel: (name: string) => `${name} 버전별 취약점`,
		columns: {
			version: '버전',
			released: '출시일',
			severity: '최고 심각도',
			total: '전체',
			cvss: '최고 CVSS',
			epss: '최고 EPSS',
			safe: '권장 버전'
		},
		openVersion: (version: string, count: number) => `${version} 취약점 ${count}건 보기`,
		noSafeInLine: { major: '같은 메이저에 없음', line: '같은 계열에 없음' },
		saferLine: { major: '상위 메이저', line: '상위 계열' },
		modulesLeft: (count: number) => `선택 모듈 취약점 ${count}건`,
		withModules: (version: string, count: number) => `${version} (선택 모듈 취약점 ${count}건)`,
		related: {
			title: '관련 패키지',
			lead: '별도 버전으로 배포되는 패키지입니다. 설치한 패키지의 버전을 기준으로 확인하세요.',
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
		loading: '취약점을 불러오는 중입니다.',
		loadFailed: '취약점을 불러오지 못했습니다.',
		known: (count: number) => `알려진 취약점 ${count}건`,
		registered: (count: number) => `지금까지 등록된 취약점 ${count}건`,
		safe: '권장 버전',
		noSafeInLine: { major: '같은 메이저에 권장 버전 없음', line: '같은 계열에 권장 버전 없음' },
		eol: (date: string) =>
			`이 계열은 ${date}에 지원이 끝났습니다. 그 뒤에 공개된 취약점은 여기에 없을 수 있습니다.`,
		eolUndated: '이 계열은 지원이 끝났습니다. 그 뒤에 공개된 취약점은 여기에 없을 수 있습니다.',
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
		unreviewed: {
			title: '출처 검토 전',
			body: '취약점은 공개됐지만 출처가 아직 이 패키지의 취약점으로 확인해 등록하지 않았습니다. 영향 범위는 CVE 기록이나 제조사 공지에 적힌 그대로입니다.',
			tag: '검토 전'
		},
		widened: {
			title: '제조사 공지 범위 추가',
			body: '제조사 공지가 출처보다 더 많은 버전을 영향받는다고 적어 그 범위를 더했습니다.'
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
	compare: {
		open: '버전 비교',
		pageTitle: (name: string, from: string, to: string) => `${name} ${from} → ${to} 비교 · SETO`,
		back: '버전 목록',
		from: '지금 버전',
		to: '옮길 버전',
		placeholder: '버전 입력',
		noMatch: '맞는 버전이 없습니다.',
		moreOptions: '버전을 입력하면 더 찾을 수 있습니다.',
		unknown: '목록에 없는 버전입니다.',
		useRecommended: (version: string) => `권장 버전 ${version} 고르기`,
		pick: '두 버전을 고르면 옮겼을 때 해결되는 취약점을 보여줍니다.',
		noRecommended: '권장 버전이 없습니다. 옮길 버전을 직접 고르세요.',
		currentClean: '지금 버전에는 알려진 취약점이 없습니다. 옮길 버전을 직접 고르세요.',
		same: '두 버전이 같습니다. 다른 버전을 고르세요.',
		single: '버전이 하나뿐이라 비교할 수 없습니다.',
		downgrade: '옮길 버전이 지금 버전보다 낮습니다.',
		swap: '두 버전 바꾸기',
		prerelease: '옮길 버전은 정식 버전이 아닌 프리릴리스입니다.',
		verdict: {
			fixed: (fixed: number) => `알려진 취약점 ${fixed}건이 해결됩니다`,
			mixed: (fixed: number, added: number) =>
				`알려진 취약점 ${fixed}건이 해결되고 ${added}건이 새로 걸립니다`,
			worse: (added: number) => `알려진 취약점 ${added}건이 새로 걸립니다`,
			unchanged: (remaining: number) => `해결되는 취약점 없이 ${remaining}건이 그대로 남습니다`,
			clean: '두 버전 모두 알려진 취약점이 없습니다',
			targetUnassessed: '옮길 버전은 지원이 끝나 해결되는지 알 수 없습니다',
			currentUnassessed: '지금 버전은 지원이 끝나 몇 건이 해결되는지 알 수 없습니다'
		},
		exploitedFixed: (count: number) => `해결되는 취약점 가운데 ${count}건은 실제 공격에 쓰였습니다.`,
		exploitedLeft: (count: number) => `옮길 버전에는 실제 공격에 쓰인 취약점 ${count}건이 걸립니다.`,
		eol: (version: string, detail: string) => `${version}: ${detail}`,
		counts: '취약점 건수',
		exploited: '실제 공격',
		groups: {
			fixed: '해결',
			missing: '옮길 버전에는 기록 없음',
			remaining: '그대로 남음',
			added: '옮길 버전에만 있음'
		},
		optionalLead: '사용하는 모듈만 확인하세요. 기본 구성 건수에는 넣지 않았습니다.',
		incomparable: (names: string) => `한쪽 버전에만 배포되어 비교하지 않은 모듈: ${names}`
	},
	dependencies: {
		open: '의존성',
		pageTitle: (name: string, version: string) => `${name} ${version} 의존성 · SETO`,
		title: '의존성 버전',
		hint: '프로젝트에서 쓰는 의존성에만 적용되는 버전입니다.',
		tableLabel: (name: string, version: string) => `${name} ${version} 의존성별 취약점`,
		loading: '의존성을 불러오는 중입니다.',
		loadFailed: '의존성을 불러오지 못했습니다.',
		missing: '이 버전의 의존성 정보가 없습니다.',
		empty: '조건에 맞는 의존성이 없습니다.'
	},
	check: {
		open: '내 스택 점검',
		title: '내 스택 점검 · SETO',
		description:
			'공개 GitHub 저장소 주소나 docker-compose.yml, Dockerfile, package.json 같은 파일로, 쓰고 있는 데이터베이스와 서버, 라이브러리의 알려진 취약점과 권장 버전을 한 번에 확인합니다.',
		lead: '쓰고 있는 도구의 취약점을 한 번에 확인합니다.',
		repository: '공개 GitHub 저장소 주소',
		submit: '점검',
		addDirectly: '스택 직접 추가',
		drop: {
			title: '또는 파일을 여기에 놓으세요',
			titleNarrow: '또는 파일을 선택하세요',
			over: '놓으면 점검합니다',
			overResult: '놓으면 스택을 추가합니다',
			files: (names: string) => `${names} 등`,
			allFiles: '지원 파일 전체 보기',
			choose: '파일 선택',
			paste: '붙여넣기'
		},
		paste: {
			label: '파일 내용',
			placeholder: '파일 내용을 붙여넣으세요',
			cancel: '취소',
			/** "찾은 파일"에 적는, 이름이 없는 파일. */
			source: '붙여넣은 내용'
		},
		loading: { label: '점검하는 중입니다', lead: '파일을 읽는 중입니다.', checking: '취약점을 확인하는 중입니다.' },
		errors: {
			emptyAddress: '저장소 주소를 입력하세요.',
			invalidAddress: 'GitHub 저장소 주소가 아닙니다.',
			missing: '저장소를 찾을 수 없습니다. 주소가 틀렸거나 비공개 저장소입니다.',
			empty: '저장소에 읽을 수 있는 파일이 없습니다.',
			limit: (time?: string) =>
				`GitHub 요청 한도를 넘었습니다. ${time ? `${time} 이후에` : '잠시 뒤에'} 다시 시도하거나 파일을 넣으세요.`,
			network: 'GitHub에 연결하지 못했습니다. 잠시 뒤에 다시 시도하거나 파일을 넣으세요.',
			noFiles: '읽을 수 있는 파일이 없습니다. 지원 파일을 확인하세요.',
			noStack: '파일에 적힌 스택이 없습니다.',
			same: '이미 넣은 파일입니다.',
			lockOnly:
				'잠금 파일만으로는 직접 설치한 라이브러리를 알 수 없습니다. package.json 같은 파일도 함께 넣으세요.',
			broken: (files: string) => `형식이 잘못되어 읽지 못했습니다: ${files}`,
			unknownText: '어떤 파일의 내용인지 알 수 없습니다. 파일을 그대로 넣어 보세요.',
			data: 'SETO 데이터를 불러오지 못했습니다. 잠시 뒤에 다시 시도하세요.',
			link: '링크를 읽을 수 없습니다. 주소가 잘렸거나 바뀌었습니다.'
		},
		notes: {
			skippedRepository: (count: number) =>
				`파일 ${count}개는 읽지 않았습니다. 저장소가 크면 하위 폴더 주소를 넣어 나눠 점검하세요.`,
			skippedFiles: (count: number) => `파일 ${count}개는 한도를 넘어 읽지 않았습니다.`,
			truncated: '파일이 많아 목록의 일부만 확인했습니다.',
			mixedNames:
				'이름이 같은 파일이 있어 잠금 파일은 쓰지 않았습니다. 폴더째 놓으면 함께 읽습니다.',
			unreadable: (files: string) => `읽지 못한 파일: ${files}`,
			dropped: (count: number) => `스택이 많아 ${count}개는 넣지 않았습니다.`,
			unavailable: '취약점 데이터를 받지 못한 스택이 있습니다.',
			incomplete: '링크가 잘렸거나 바뀌어 일부 스택을 읽지 못했습니다.'
		},
		result: {
			mine: '내 스택',
			shared: '공유받은 점검 결과',
			sharedLead: '최신 데이터로 다시 확인한 결과입니다.',
			units: (count: number) => `${count}개`,
			directOnly: '직접 설치한 라이브러리만 셉니다.',
			filesRead: '읽은 파일',
			moreFiles: (count: number) => `외 ${count}개`,
			again: '새로 점검'
		},
		kinds: {
			label: '종류',
			all: '모든 종류',
			server: '데이터베이스·서버',
			library: '라이브러리'
		},
		status: { affected: '취약점 있음', clean: '알려진 취약점 없음' },
		add: '스택 추가',
		remove: '삭제',
		removeItem: (name: string, version: string) => `${name} ${version} 삭제`,
		stack: '스택',
		tableLabel: '스택별 취약점',
		columns: {
			version: '사용 버전',
			written: '적힌 버전',
			reason: '이유',
			files: '찾은 파일'
		},
		order: '실제 공격, 심각도, 건수 순으로 놓습니다.',
		addedByHand: '직접 추가',
		moduleCount: (count: number) => `선택 모듈 ${count}건`,
		openVulnerabilities: (name: string, version: string, count: number) =>
			`${name} ${version} 취약점 ${count}건 보기`,
		openModules: (name: string, version: string, count: number) =>
			`${name} ${version} 선택 모듈 취약점 ${count}건 보기`,
		/** 범위로 적혀 있어 그 범위의 가장 낮은 버전으로 확인했다. */
		floor: '최소 버전 기준',
		/** 가장 낮은 버전에는 없지만 범위 안의 다른 버전에는 취약점이 있다. */
		affectedInRange: '다른 버전에 취약점 있음',
		allVersions: (name: string) => `${name} 모든 버전`,
		safe: {
			shortSafe: (version: string) => `권장 ${version}`,
			shortUpper: (version: string) => `상위 ${version}`,
			shortNone: '권장 없음'
		},
		picker: {
			label: (name: string) => `${name} 버전`,
			choose: '버전 고르기',
			unknown: '모름'
		},
		empty: '추가한 스택이 없습니다.',
		nothingChecked: '취약점을 확인한 스택이 없습니다.',
		noMatch: '조건에 맞는 스택이 없습니다.',
		clearFilters: '필터 지우기',
		unknown: {
			title: '확인 못 함',
			count: (count: number) => `확인 못 함 ${count}개`,
			lead: '위 건수에 넣지 않았습니다.',
			leadPick: '쓰고 있는 버전을 고르면 위 표에 넣습니다.',
			tableLabel: '확인하지 못한 스택',
			sources: { docker: 'Docker 이미지', runtime: '버전 파일' },
			reasons: {
				range: () => '범위만 적혀 있어 정확한 버전을 알 수 없음',
				series: (head?: string) =>
					head ? `${head}.x 중 어느 버전인지 알 수 없음` : '정확한 버전을 알 수 없음',
				floating: (tag = 'latest') =>
					tag === 'latest' ? 'latest는 고정된 버전이 아님' : `${tag} 태그는 고정된 버전이 아님`,
				missing: () => '버전이 적혀 있지 않음',
				managed: () => '버전을 상위 POM이나 BOM에서 정해 알 수 없음',
				variable: (name?: string) =>
					name ? `변수 ${name}의 값을 알 수 없음` : '변수의 값을 알 수 없음',
				digest: () => '다이제스트만 적혀 있어 버전을 알 수 없음',
				registry: () => '공개 레지스트리의 이미지가 아님',
				direct: () => '저장소나 주소에서 바로 설치해 버전을 알 수 없음',
				ambiguous: () => '잠금 파일에 버전이 여러 개라 어느 것인지 알 수 없음',
				derived: () => '이미지 태그가 이 제품의 버전이 아님',
				unlisted: () => 'SETO의 버전 목록에 없음',
				unavailable: () => '취약점 데이터를 받지 못함'
			}
		},
		unregistered: {
			title: '아직 등록되지 않은 스택',
			count: (count: number) => `아직 등록되지 않은 스택 ${count}개`,
			lead: 'SETO에 등록되지 않아 취약점을 확인하지 못했습니다. 건수에도 넣지 않았습니다.',
			reasons: {
				notLibrary: '라이브러리가 아니어서 확인할 수 없음',
				waiting: '아직 확인하지 않음',
				unpublished: '공개된 버전인지 확인되지 않음',
				failed: '확인 요청이 실패함'
			}
		},
		osv: {
			source: (registry: string) => `${registry} · OSV에서 확인`,
			ask: 'OSV에서 확인',
			consent: (count: number, places: string) =>
				`누르면 라이브러리 ${count}개의 이름과 버전을 ${places}에 보냅니다.`,
			pending: (count: number) => `라이브러리 ${count}개를 OSV에서 확인하는 중`,
			done: (count: number) => `라이브러리 ${count}개를 OSV에서 확인했습니다.`,
			failed: (count: number) => `OSV에서 확인하지 못한 라이브러리가 ${count}개 있습니다.`,
			listLead: 'OSV에서 바로 확인했습니다. EPSS와 실제 공격 여부는 확인하지 않았습니다.'
		},
		notices: {
			files: (count: number) => `파일 ${count}개를 추가했습니다.`,
			moved: (name: string, version: string) =>
				`${name} ${version}의 결과를 위 표에 넣었습니다.`,
			returned: (name: string) => `${name}: 확인 못 함으로 옮겼습니다.`,
			changed: (name: string, version: string, verdict: string) => `${name} ${version}: ${verdict}`
		},
		verdict: {
			affected: (count: number) => `취약점 ${count}건`,
			modules: (count: number) => `선택 모듈 취약점 ${count}건`
		},
		adding: {
			product: '스택',
			productPlaceholder: '스택 이름',
			noProduct: '맞는 스택이 없습니다.',
			moreProducts: '이름을 입력하면 더 찾을 수 있습니다.',
			version: '버전',
			latest: '최신',
			listed: '목록에 있음',
			fills: (written: string) =>
				`확인 못 함에 ${written}${ro(written)} 적혀 있습니다. 맞는 버전을 고르면 그 줄에 채웁니다.`,
			another: (versions: string) =>
				`${versions} 버전이 이미 있습니다. 다른 버전은 따로 추가합니다.`,
			needProduct: '스택을 고르세요.',
			needVersion: '버전을 고르세요.',
			duplicate: '이미 목록에 있는 버전입니다.',
			added: '추가한 스택',
			none: '아직 없습니다.',
			done: '결과 보기',
			submit: '추가',
			announce: (name: string, version: string, verdict: string) =>
				`${name} ${version} 추가: ${verdict}`
		},
		sharing: {
			lead: '링크를 아는 사람은 누구나 이 스택과 버전을 볼 수 있습니다.',
			copy: '링크 복사'
		}
	},
	feed: {
		subscribe: '구독',
		title: (name: string) => `${name} 새 취약점 · SETO`,
		description: (name: string) => `${name}에 새로 등록된 취약점입니다.`,
		baseOnly: '선택 모듈과 관련 패키지의 취약점은 넣지 않습니다.',
		heading: (name: string) => `${name} 새 취약점 구독`,
		lead: '새 취약점이 등록되면 RSS로 알려줍니다.',
		address: 'RSS 구독 앱에 넣을 주소',
		slack: 'Slack 채널에 붙여 넣을 명령',
		copy: '복사',
		copied: '복사됨'
	},
	range: {
		from: (version: string) => `${version} 이상`,
		before: (version: string) => `${version} 미만`,
		upTo: (version: string) => `${version} 이하`,
		join: (from: string, to: string) => `${from} ${to}`,
		all: '모든 버전',
		more: (count: number) => `외 ${count}개`
	},
	notice: {
		open: '안내',
		title: '안내',
		about: {
			heading: '이 사이트가 하는 일',
			body: '자주 사용하는 라이브러리, 프레임워크, 언어, 데이터베이스의 버전마다 알려진 취약점이 몇 건 걸리는지 표로 보여줍니다. 버전을 누르면 그 버전에 걸리는 취약점과, 옮겨 갈 수 있는 버전을 볼 수 있습니다.'
		},
		limits: {
			heading: '알아둘 점',
			items: [
				{
					lead: '실시간이 아닙니다.',
					body: '데이터는 하루에 한 번 갱신합니다. 오늘 공개된 취약점은 다음 갱신 뒤에 보입니다.'
				},
				{
					lead: '출처가 검토하기 전인 취약점은 일부만 보입니다.',
					body: '취약점이 공개돼도 출처가 패키지와 버전을 확인해 등록하기까지 며칠에서 몇 주가 걸릴 수 있습니다. 그동안은 CVE 기록이 패키지와 버전 범위를 정확히 적은 것만 "검토 전" 표시를 붙여 보여줍니다.'
				},
				{
					lead: '"알려진 취약점 없음"은 안전하다는 뜻이 아닙니다.',
					body: '공개 데이터에 등록된 항목이 없다는 뜻입니다.'
				},
				{
					lead: '권장 버전은 알려진 취약점이 없는 가장 새로운 정식 버전입니다.',
					body: '같은 메이저에서 고르고, PHP 8.4처럼 계열마다 따로 지원하는 제품은 같은 계열에서 고릅니다. 없으면 가까운 상위 버전을 알려 줍니다. 배포자가 거둬들인 버전과 지원이 끝난 버전은 고르지 않습니다. 다만 지원 종료일은 언어, 데이터베이스, 서버만 확인합니다. 선택 모듈에 취약점이 남아 있으면 건수를 함께 적습니다.'
				},
				{
					lead: '그 패키지에 등록된 취약점만 셉니다.',
					body: '그 패키지가 가져다 쓰는 다른 패키지의 취약점은 포함하지 않습니다.'
				},
				{
					lead: '지원이 끝난 버전은 제조사가 새 취약점을 평가하지 않습니다.',
					body: '표에 없어도 영향받을 수 있습니다.'
				},
				{
					lead: '제목과 요약의 번역은 기계 번역입니다.',
					body: '새로 등록된 취약점은 번역 전까지 원문으로 보입니다. 정확한 내용은 상세 화면의 원문 링크에서 확인하세요.'
				}
			]
		},
		data: {
			heading: '데이터',
			body: 'OSV, GitHub Advisory Database, NVD, FIRST EPSS, CISA KEV, CVE 공식 기록에서 가져옵니다. 마지막 갱신 시각은 화면 아래에 있습니다.'
		},
		contact: {
			heading: '문의',
			body: '틀린 내용이나 빠진 대상은 저장소에 알려 주세요.',
			link: 'GitHub 저장소'
		}
	},
	footer: {
		updated: (time: string) => `최근 갱신 ${time}`,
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
