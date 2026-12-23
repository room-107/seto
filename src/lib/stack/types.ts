import type { EcosystemId } from '#lib/data/types.ts';

/** 파일에 적힌 이름이 어디의 이름인지. runtime은 .nvmrc처럼 도구 이름만 적는 파일이다. */
export type StackSource = Exclude<EcosystemId, 'db'> | 'docker' | 'runtime';

/** 정확한 버전을 알 수 없는 까닭. 화면의 문구는 메시지 파일에 있다. */
export const OPEN_REASONS = [
	/** 범위만 적혀 있다. */
	'range',
	/** 버전의 앞자리만 적혀 있다. detail은 그 앞자리다. */
	'series',
	/** latest처럼 가리키는 버전이 바뀐다. detail은 태그다. */
	'floating',
	/** 버전이 적혀 있지 않다. */
	'missing',
	/** 상위 POM이나 BOM이 정한다. */
	'managed',
	/** 기본값이 없는 변수다. detail은 변수 이름이다. */
	'variable',
	/** 다이제스트로만 적혀 있다. */
	'digest',
	/** 공개 레지스트리의 이미지가 아니다. */
	'registry',
	/** 저장소나 주소에서 바로 설치한다. */
	'direct',
	/** 잠금 파일에 버전이 여러 개다. */
	'ambiguous',
	/** 이미지 태그가 그 제품의 버전이 아니다. */
	'derived',
	/** 버전은 알지만 SETO의 목록에 없다. */
	'unlisted',
	/** 취약점 데이터를 받지 못했다. */
	'unavailable'
] as const;

export type OpenReason = (typeof OPEN_REASONS)[number];

export type Open = { reason: OpenReason; detail?: string };

/**
 * 파일에서 읽은 버전.
 * - version: 하나로 정해진 버전
 * - tag: 이미지 태그나 버전 파일의 값. 정해진 버전인지는 제품의 버전 목록을 봐야 안다
 * - open: 하나로 정할 수 없다
 */
export type Pin =
	{ kind: 'version'; version: string } | { kind: 'tag'; tag: string } | ({ kind: 'open' } & Open);

/** 파일에 직접 적힌 스택 하나. */
export type Declared = {
	source: StackSource;
	name: string;
	/** 파일에 적힌 그대로의 버전. 화면의 "적힌 버전"이다. */
	written: string;
	pin: Pin;
	file: string;
	/** 버전이 적혀 있지 않은 의존성에, 스프링 부트가 버전을 정하는 프로젝트이면 붙인다. */
	managedBy?: ManagedBy;
};

/** 프로젝트가 쓰는 스프링 부트와, 부트의 BOM보다 먼저 버전을 정할 수 있는 것. */
export type ManagedBy = {
	boot: string;
	/** 부트를 상위 POM으로 쓴다. */
	inherited?: true;
	/** 프로젝트가 정한 속성. BOM의 속성과 이름이 같으면 이 값이 쓰인다. 값을 읽지 못했으면 비어 있다. */
	properties: Record<string, string>;
	/** 다른 BOM이나 설정이 버전을 정할 수 있는 그룹이나 좌표. 무엇을 정하는지 모르는 것이 있으면 all이다. */
	contested: string[] | 'all';
};

export type InputFile = { path: string; text: string };
