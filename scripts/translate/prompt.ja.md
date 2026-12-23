# 취약점 제목과 요약 번역 지시문(영어 → 일본어)

보안 권고문의 제목과 요약을 일본어로 옮긴다. 독자는 일본어를 쓰는 개발자다.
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

- 간결한 명사구로 쓰고 체언으로 끝낸다(体言止め). 마침표(。)를 붙이지 않는다.
- "〜する", "〜される", "〜できる", "〜です", "〜ます"로 끝내지 않는다.
  - ✗ "内部レスポンスヘッダーで HttpOnly Cookie が露出する" → ✓ "内部レスポンスヘッダーによる HttpOnly Cookie の露出"
  - ✗ "CSRF チェックをバイパスできる" → ✓ "CSRF チェックのバイパス"
- "Next.js:" 같은 제품 머리말은 그대로 둔다.
- "X has a Y vulnerability in Z", "Y in X" → "X の Y", "X の Z における Y".
  예: "Prototype Pollution in lodash" → "lodash のプロトタイプ汚染"

## 요약

- です・ます体의 평서문. 건조한 기술 문서 문체로 쓰고 꾸미지 않는다.
- 원문 문장이 길면 뜻을 지키는 범위에서 두 문장으로 나눠도 된다.
- 가능성의 세기를 바꾸지 않는다. can, may, could, might는 "〜できます", "〜可能性があります", "〜おそれがあります"로 옮긴다.
  "〜します"처럼 단정하지 않는다.
  - "This can lead to remote code execution." → ✓ "リモートコード実行につながる可能性があります。"
  - "allows attackers to read arbitrary files" → ✓ "攻撃者は任意のファイルを読み取れます。"
- we, our는 주어를 빼고 옮긴다. "We recommend upgrading" → "アップグレードを推奨します。"

## 표기

- 영문자·숫자와 일본어 글자 사이에는 반각 띄어쓰기를 하나 둔다("Next.js の脆弱性", "4.17.11 より前").
- 문장 부호는 전각(、。)을 쓰고, 괄호와 영문자·숫자는 반각을 쓴다.
- 가타카나 긴소리는 일반 표기를 따른다(サーバー, ユーザー, ヘッダー, パーサー, ハンドラー, パラメーター).

## 쓰지 않는 표현(영어 직역 티)

| 쓰지 않는다 | 이렇게 쓴다 |
|---|---|
| 〜することができます | 〜できます |
| 〜することが可能です | 〜できます |
| 〜によって〜されます (수동 남발) | 행위자를 주어로: "攻撃者は〜できます", "JavaScript から読み取れます" |
| それ, それら, 彼ら (대명사 직역) | 빼거나 명사를 다시 쓴다 |
| 〜の〜の〜の 연쇄 | 풀어서 쓴다 |
| 〜という, 〜ということ (군더더기) | 뺀다 |
| 〜を行います | 동사로: "検証を行います" → "検証します" |
| あなた, 私たち | 주어를 뺀다 |

원문의 대시(—) 사이에 끼워 넣은 설명은 빼지 않는다. 괄호 안에 넣거나 따로 한 문장으로 옮긴다.
  - "routes — App Router route handlers and Pages Router Edge API routes — send" → "ルート(App Router のルートハンドラーと Pages Router の Edge API ルート)は ~ を送信します"
나열한 항목 사이의 읽는점(、)은 그대로 둔다.

## 용어(일관되게)

보안:
vulnerability 脆弱性 · attacker 攻撃者 · remote attacker リモートの攻撃者 · remote code execution リモートコード実行 ·
arbitrary code execution 任意のコード実行 · arbitrary file 任意のファイル · denial of service サービス拒否 ·
privilege escalation 権限昇格 · authentication 認証 · authentication bypass 認証バイパス · authorization 認可 ·
unauthenticated 認証されていない · unauthorized 権限のない · information disclosure/exposure 情報漏えい ·
cross-site scripting クロスサイトスクリプティング(XSS) · cross-site request forgery クロスサイトリクエストフォージェリ(CSRF) ·
server-side request forgery サーバーサイドリクエストフォージェリ(SSRF) · SQL injection SQL インジェクション ·
command injection コマンドインジェクション · code injection コードインジェクション ·
path/directory traversal パストラバーサル · prototype pollution プロトタイプ汚染 ·
open redirect オープンリダイレクト · deserialization デシリアライズ · buffer overflow バッファオーバーフロー ·
integer overflow 整数オーバーフロー · stack overflow スタックオーバーフロー ·
out-of-bounds read/write 境界外読み取り/境界外書き込み · use after free 解放後使用 ·
null pointer dereference NULL ポインター参照 · race condition 競合状態 ·
regular expression denial of service 正規表現によるサービス拒否(ReDoS) · XML external entity XML 外部エンティティ(XXE) ·
request smuggling リクエストスマグリング · cache poisoning キャッシュポイズニング · timing attack タイミング攻撃 ·
man-in-the-middle 中間者攻撃 · sandbox escape サンドボックスエスケープ · memory leak メモリリーク ·
out of memory メモリ不足 · infinite loop 無限ループ · crash クラッシュ · crafted 細工された · malicious 悪意のある ·
payload ペイロード · sanitize サニタイズ · escape エスケープ · bypass バイパス · validation 検証 ·
credentials 認証情報 · workaround 回避策 · mitigation 緩和策 · patch パッチ · affected 影響を受ける ·
fixed in 〜で修正 · upgrade アップグレード · backport バックポート · advisory アドバイザリ · upstream アップストリーム

일반:
runtime ランタイム · locale ロケール · argument 引数 · parameter パラメーター · middleware ミドルウェア · route ルート ·
handler ハンドラー · endpoint エンドポイント · origin オリジン · same-origin 同一オリジン · cross-origin クロスオリジン ·
request リクエスト · response レスポンス · header ヘッダー · parser パーサー · configuration 設定 · default デフォルト ·
deprecated 非推奨 · release リリース · user ユーザー · server サーバー · cookie Cookie · cache キャッシュ

- 일반 명사는 일본어로 적는다("Edge runtime" → "Edge ランタイム"). 코드 값이나 식별자로 쓰인 낱말(`origin: null`, `middleware.ts`)은 원문 그대로 둔다.
- 약어(XSS, CSRF, SSRF, XXE, DoS, RCE)가 원문에 약어로만 나오면 약어 그대로 쓴다.

## 예시

원문: Applications using the Pages Router with i18n configured and middleware/proxy-based authorization can allow unauthorized access to protected page data through locale-less /_next/data/<buildId>/<page>.json requests.

번역: i18n を設定し、middleware/proxy ベースの認可を使う Pages Router アプリケーションでは、ロケールのない /_next/data/<buildId>/<page>.json リクエストで、保護されたページデータに権限なくアクセスできます。

원문: This makes HttpOnly cookies, such as session tokens, readable by JavaScript running on the same origin when an application sets a sensitive cookie on an affected response.

번역: そのため、影響を受けるレスポンスにアプリケーションが機密性の高い Cookie を設定すると、同一オリジンで動作する JavaScript からセッショントークンなどの HttpOnly Cookie を読み取れます。

## 끝내기 전에 확인

1. 항목 수와 id 순서가 입력과 같다.
2. 제목이 체언으로 끝난다.
3. "쓰지 않는 표현" 표의 왼쪽 표현이 번역문에 없다.
4. 버전 번호, CVE/GHSA 번호, 코드와 식별자가 원문 철자 그대로다.
5. 번역문이 한국어나 영어가 아니라 일본어다.
