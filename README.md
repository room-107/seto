<h1 align="center">
<img src="./src/lib/assets/favicon.svg" alt="" width="32" height="32" align="absmiddle" />
SETO
</h1>

<p align="center">
쓰는 기술 스택의 버전마다 어떤 취약점에 걸리는지 표로 봅니다.
</p>

<p align="center">
<a href="https://seto-no2.pages.dev">seto-no2.pages.dev</a>
</p>

---

## 소개

SETO는 자주 사용하는 라이브러리, 프레임워크, 언어, 데이터베이스의 버전마다 알려진 취약점이 몇 건 걸리는지,
알려진 취약점이 없는 버전은 어느 것인지를 패키지 하나에 표 하나로 보여줍니다.

프레임워크는 한 페이지에 모아 보여줍니다. 표 위의 ‘집계 범위’에서 기본 구성에 포함되는 패키지를
확인할 수 있고, 같은 번호로 출시되는 선택 모듈의 취약점은 버전 행의 별도 열에서 확인할 수 있습니다.

공개 데이터에 등록된 취약점만 다룹니다. 취약점이 없다고 나와도 안전하다는 뜻은 아닙니다.

- 대상 910개: npm, Maven, PyPI, Packagist, RubyGems, Go, crates.io, NuGet의 라이브러리와
  언어·런타임(PHP, Node.js, Python, Ruby, Go, Rust, Java, .NET), 데이터베이스(PostgreSQL, MySQL,
  MariaDB, Oracle Database, Redis, MongoDB, Elasticsearch), 인프라·운영 도구(nginx, Kafka,
  RabbitMQ, Kubernetes, Grafana 등)
- 취약점마다 심각도, CVSS, EPSS, 실제 공격 여부(CISA KEV)
- 한국어, 영어, 일본어
- 정적 사이트이고 데이터는 하루에 한 번 갱신합니다
- 스택 점검에서 공유를 누르면 스택의 이름과 버전, 만든 날짜만 Cloudflare D1에 저장해 짧은 링크를 만듭니다.
  저장하지 못하면 스택을 주소에 모두 적은 긴 링크를 씁니다

## 개발

Node 22.18 이상과 pnpm 10이 필요합니다.

```sh
pnpm install
pnpm dev            # 개발 서버. 공유는 긴 링크로 됩니다
pnpm test           # 단위 테스트와 스토리 테스트
pnpm test:e2e       # 화면 테스트
pnpm build && pnpm preview:pages   # 짧은 공유 링크까지 로컬에서 확인
pnpm collect        # static/data의 데이터를 다시 수집
```

## 데이터 출처

OSV, GitHub Advisory Database (CC BY 4.0), NVD, FIRST EPSS, CISA KEV, CVE 공식 기록.

이 사이트는 NVD API를 사용하지만 NVD의 보증이나 인증을 받지 않았습니다.
(This product uses the NVD API but is not endorsed or certified by the NVD.)
