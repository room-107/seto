/** 배포된 주소. 검색엔진에 알리는 절대 주소(canonical, hreflang)에 쓴다. 도메인을 바꾸면 여기만 고친다. */
export const SITE_ORIGIN = 'https://seto-no2.pages.dev';

/** 소스 저장소. 안내에서 틀린 내용을 알릴 곳으로 건다. */
export const REPOSITORY_URL = 'https://github.com/room-107/seto';

/** IndexNow(네이버, Bing에 바뀐 주소를 알리는 규약)의 키. 같은 값을 static/{키}.txt 로 내보낸다. 비밀 값이 아니다. */
export const INDEXNOW_KEY = '179d674adfeeb4da0aaa6cd95d321d62';

/**
 * 검색엔진 관리 도구가 사이트 소유를 확인하는 값. 모든 페이지의 head에 meta 태그로 내보낸다.
 * 이름은 meta의 name, 값은 content다. 비밀 값이 아니다.
 */
export const SITE_VERIFICATIONS: Record<string, string> = {
	'google-site-verification': 'jM5aNsLqb5_xvN0QDNlzFOPjIGAE65JuwymdZk4MXQk'
};
