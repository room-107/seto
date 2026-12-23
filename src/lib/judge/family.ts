/** 버전 하나와, 그 버전을 설치하면 버전이 정해지는 다른 패키지. */
export type Pinnable = { version: string; pinned?: Record<string, string> };

export type FamilyMember = { name: string; versions: readonly string[] };

/**
 * 같은 프레임워크가 같은 번호로 함께 내는 패키지를 본체의 그 번호에 묶는다.
 * 프레임워크 버전 하나를 쓰면 그 번호의 패키지들을 같이 쓰게 되므로, 본체가 직접 정한 버전과 똑같이 다룬다.
 * 그 번호로 나온 적이 없는 패키지는 그 줄에 묶지 않는다(spring-webflux는 5.0부터 있다).
 */
export function pinFamily<Release extends Pinnable>(
	releases: readonly Release[],
	members: readonly FamilyMember[],
	normalize: (version: string) => string | undefined
): Release[] {
	if (!members.length) return [...releases];
	const published = members.map(({ name, versions }) => ({
		name,
		// 표기가 달라도(1.0, 1.0.0) 같은 번호면 그 패키지가 적은 표기로 묻는다.
		byNumber: new Map(versions.map((version) => [normalize(version), version]))
	}));
	return releases.map((release) => {
		const number = normalize(release.version);
		const pins = published.flatMap(({ name, byNumber }) => {
			const version = number === undefined ? undefined : byNumber.get(number);
			return version === undefined ? [] : [[name, version] as const];
		});
		return pins.length
			? { ...release, pinned: { ...release.pinned, ...Object.fromEntries(pins) } }
			: release;
	});
}
