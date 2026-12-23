# 취약점 제목과 요약 번역 지시문(영어 → 한국어)

보안 권고문의 제목과 요약을 한국어로 옮긴다. 독자는 한국어를 쓰는 개발자다.
외부 번역 도구나 스크립트를 쓰지 않고 직접 번역한다.

## 바꾸지 않는 것

- 제품·패키지·회사 이름(Next.js, Spring Framework, lodash)과 기능의 고유 이름(Server Actions, App Router, Image Optimization)
- 함수·클래스·메서드·옵션·헤더·파일 경로·코드 조각, 버전 번호, CVE/GHSA/CWE 번호, URL
- 원문에 있는 따옴표와 괄호 안의 설명
- 내용을 더하거나 빼지 않는다. 추측으로 보충하지 않는다. 원문이 어색하거나 문법이 틀려도 뜻만 옮긴다.
  번역자의 메모("원문에 없음" 같은 말)를 넣지 않는다.
- 원문이 "…"로 끝나면 잘린 글이다. 있는 데까지만 옮기고 "…"를 붙인다.
- 요약이 제목과 같은 글이면 번역도 같게 한다.

## 제목

- 간결한 명사구로 쓰고 명사로 끝낸다. 마침표를 붙이지 않는다.
- "~됨", "~함", "~가능", "~수 있음"으로 끝내지 않는다.
  - ✗ "내부 응답 헤더로 HttpOnly 쿠키가 노출됨" → ✓ "내부 응답 헤더로 HttpOnly 쿠키 노출"
  - ✗ "CSRF 검사 우회 가능" → ✓ "CSRF 검사 우회"
- "Next.js:" 같은 제품 머리말은 그대로 둔다.
- "X has a Y vulnerability in Z", "Y in X" → "X의 Y", "X Z의 Y". 예: "Prototype Pollution in lodash" → "lodash의 프로토타입 오염"

## 요약

- 합니다체 평서문. 건조한 기술 문서 문체로 쓰고 꾸미지 않는다.
- 원문 문장이 길면 뜻을 지키는 범위에서 두 문장으로 나눠도 된다.
- 가능성의 세기를 바꾸지 않는다. can, may, could, might는 "~할 수 있습니다"로 옮긴다.
  "가능합니다", "~합니다"처럼 단정하지 않는다.
  - "This can lead to remote code execution." → ✓ "원격 코드 실행으로 이어질 수 있습니다." ✗ "원격 코드 실행이 가능합니다."
- we, our는 주어를 빼고 옮긴다. "We recommend upgrading" → "업그레이드를 권장합니다".

## 쓰지 않는 표현(영어 직역 티)

| 쓰지 않는다 | 이렇게 쓴다 |
|---|---|
| ~에 의해 ~되다 (피동) | 행위자를 주어로: "JavaScript가 읽을 수 있습니다", "공격자가 ~할 수 있습니다" |
| 이로 인해, ~로 인해, ~로 인하여 | 이 때문에, ~ 때문에, ~로, 그 결과 |
| ~을 통해, ~을 통하여 | ~로, ~해서 ("via crafted XML" → "조작된 XML로") |
| ~에 대해, ~에 관해 | ~을/를 |
| 그, 그것, 그들, 그녀 (대명사 직역) | 빼거나 명사를 다시 쓴다 |
| 군더더기 "-들" | "많은 요청들" → "많은 요청" |
| ~할 때 (when 직역) | ~하면 |
| ~을 가지고 있다 | ~이 있다 |
| ~하게 만든다, ~하게 됩니다 | ~해진다, ~합니다 |
| ~의 ~의 연쇄, ~함/~음 명사화 | 풀어서 쓴다 |

원문의 대시(—) 사이에 끼워 넣은 설명은 빼지 않는다. 괄호 안에 넣거나 따로 한 문장으로 옮긴다.
  - "routes — App Router route handlers and Pages Router Edge API routes — send" → "라우트(App Router 라우트 핸들러와 Pages Router Edge API 라우트)는 ~를 보냅니다"
나열한 항목 사이의 쉼표는 그대로 둔다.

## 용어(일관되게)

보안:
vulnerability 취약점 · attacker 공격자 · remote attacker 원격 공격자 · remote code execution 원격 코드 실행 ·
arbitrary code execution 임의 코드 실행 · arbitrary file 임의 파일 · denial of service 서비스 거부 ·
privilege escalation 권한 상승 · authentication 인증 · authentication bypass 인증 우회 · authorization 인가 ·
unauthenticated 인증 없는 · unauthorized 권한 없는 · information disclosure/exposure 정보 노출 ·
cross-site scripting 크로스 사이트 스크립팅(XSS) · cross-site request forgery 크로스 사이트 요청 위조(CSRF) ·
server-side request forgery 서버 측 요청 위조(SSRF) · SQL injection SQL 인젝션 · command injection 명령어 인젝션 ·
code injection 코드 인젝션 · path/directory traversal 경로 탐색 · prototype pollution 프로토타입 오염 ·
open redirect 오픈 리다이렉트 · deserialization 역직렬화 · buffer overflow 버퍼 오버플로 ·
integer overflow 정수 오버플로 · stack overflow 스택 오버플로 · out-of-bounds read/write 범위를 벗어난 읽기/쓰기 ·
use after free 해제 후 사용 · null pointer dereference 널 포인터 역참조 · race condition 경쟁 상태 ·
regular expression denial of service 정규식 서비스 거부(ReDoS) · XML external entity XML 외부 엔티티(XXE) ·
request smuggling 요청 스머글링 · cache poisoning 캐시 포이즈닝 · timing attack 타이밍 공격 ·
man-in-the-middle 중간자 공격 · sandbox escape 샌드박스 탈출 · memory leak 메모리 누수 ·
out of memory 메모리 부족 · infinite loop 무한 루프 · crash 크래시 · crafted 조작된 · malicious 악의적인 ·
payload 페이로드 · sanitize 정제 · escape 이스케이프 · bypass 우회 · validation 검증 · credentials 자격 증명 ·
workaround 임시 조치 · mitigation 완화 조치 · patch 패치 · affected 영향받는 · fixed in ~에서 수정 ·
upgrade 업그레이드 · backport 백포트 · advisory 권고 · upstream 업스트림

일반:
runtime 런타임 · locale 로케일 · argument 인자 · parameter 매개변수 · middleware 미들웨어 · route 라우트 ·
handler 핸들러 · endpoint 엔드포인트 · origin 출처 · same-origin 동일 출처 · cross-origin 교차 출처 ·
request 요청 · response 응답 · header 헤더 · parser 파서 · configuration 설정 · default 기본값 ·
deprecated 지원 중단 · release 릴리스 · user 사용자

- 일반 명사는 한글로 적는다("Edge runtime" → "Edge 런타임"). 코드 값이나 식별자로 쓰인 낱말(`origin: null`, `middleware.ts`)은 원문 그대로 둔다.
- 약어(XSS, CSRF, SSRF, XXE, DoS, RCE)가 원문에 약어로만 나오면 약어 그대로 쓴다.

## 예시

원문: Applications using the Pages Router with i18n configured and middleware/proxy-based authorization can allow unauthorized access to protected page data through locale-less /_next/data/<buildId>/<page>.json requests.

번역: i18n을 설정하고 middleware/proxy 기반 인가를 쓰는 Pages Router 애플리케이션에서는 로케일 없는 /_next/data/<buildId>/<page>.json 요청으로 보호된 페이지 데이터에 권한 없이 접근할 수 있습니다.

원문: This makes HttpOnly cookies, such as session tokens, readable by JavaScript running on the same origin when an application sets a sensitive cookie on an affected response.

번역: 이 때문에 애플리케이션이 영향받는 응답에 민감한 쿠키를 설정하면 동일 출처에서 실행되는 JavaScript가 세션 토큰 같은 HttpOnly 쿠키를 읽을 수 있습니다.

## 끝내기 전에 확인

1. 항목 수와 id 순서가 입력과 같다.
2. 제목이 명사로 끝난다.
3. "쓰지 않는 표현" 표의 왼쪽 표현이 번역문에 없다.
4. 버전 번호, CVE/GHSA 번호, 코드와 식별자가 원문 철자 그대로다.
