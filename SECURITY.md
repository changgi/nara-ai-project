# 보안 정책 · 위협 모델 · 취약점 제보

NARA-AI는 **국가기록물**을 다루는 참조 구현입니다. 다루는 자료의 성격상, 결함 하나가 곧 개인정보 노출이나 기록물 훼손으로 이어질 수 있습니다. 공개 이슈 대신 아래 **비공개 경로**로 알려 주세요.

이 문서는 위협 모델(SECURITY.md)과 취약점 제보 정책을 함께 담습니다 — 기능을 더할 때는 **신뢰 경계**를 먼저 봅니다.

## 자산 (Assets)

| 자산 | 왜 지키나 |
|---|---|
| 기록물 원문 · 메타데이터 · BRM 분류 | 원문이 밖으로 나가거나 잘못 공개되면 그 자체가 사고다. 데모 데이터는 모두 가짜다 |
| 개인정보 탐지 · 마스킹 결과 | 탐지된 값과 마스킹 본문이 로그·오류·생성 문서로 새지 않아야 한다 |
| HITL G1~G4 승인 이력 · 감사로그(CSV/JSON) | 공공기록물법 감사추적(10년 보존)의 근거. 결정 시각(KST·ISO 8601)·게이트·사유·재작업 회차 |
| 생성 문서(종합 검토 보고서·회의록·브리핑·인수인계 매뉴얼·CSV·ICS·ZIP) | 브라우저 안에서 만들어야 하고 원문 개인정보를 담지 않는다 |
| 검색 인덱스(`data/db/cpu_vectors.json`) · 모델 체크포인트 | 인덱스·모델 변조는 판정 전체를 바꾼다 |
| 비밀 키 · 토큰(`.env`, `VERCEL_TOKEN` 등) | 저장소에는 어떤 비밀도 두지 않는다 |

## 행위자 (Actors)

| 행위자 | 하는 일 | 위험 |
|---|---|---|
| 처리과 · 기록관 담당자, 공개 심사자 | 검색 · 분류 · 비식별 · HITL 승인 | 승인 없이 확정, 원문 개인정보를 외부 도구로 복사 |
| 국민 · 외부 방문자 | 쇼케이스 열람, 검색 질의(`?q=`) | 입력값으로 경로 · 응답을 탐색 |
| 기관 운영자 | 배포 · 환경 설정 · 백업 | 비밀 키를 저장소·로그에 남김 |
| 외부 공격자 | 기록물 본문에 심은 프롬프트 주입, 경로 탐색, 대용량 입력 | 판정·분류를 바꾸거나 내부 파일을 읽음 |
| 잘못 움직이는 AI 에이전트 · MCP 도구 | 분류 · 메타데이터 · 비식별 처리 호출 | 도구 경계를 넘어 확정하거나 원문을 그대로 내보냄 |
| 제3자 서비스(Vercel · GitHub · Supabase) | 호스팅 · CI · 클라우드 폴백 | 저장소 설정과 배포 권한 |

## 신뢰 경계 (Trust boundaries)

믿지 않는 입력이 들어오는 곳 — 여기서 검증 · 이스케이프 · 권한 확인을 한다.

1. **브라우저 ↔ API** — 쇼케이스(`docs/index.html`)와 앱 UI(`public/index.html`)가 보내는 JSON 본문. Pydantic 모델과 `api/app.py` 의 엔드포인트에서 검증한다.
2. **URL 경로 · 질의 매개변수** — `/brm/…` · `/dict/…` · `/redaction/…` · `/ocr/…` · `/pii/…`. 경로 매개변수로 입력 폴더 밖 파일을 읽지 않는다.
3. **기록물 본문 → 모델 · 에이전트** — 기록물 안의 지시문은 데이터이지 명령이 아니다. 프롬프트 주입이 판정 · 분류를 바꾸지 못하게 하고, 확정은 HITL G1~G4 를 거친다.
4. **오류 응답 · 로그** — 내부 스택 · 경로 · 키 이름을 응답에 넣지 않는다(CWE-209, `gate_selftest` 의 `error-detail-leak` 가 지킨다).
5. **브라우저 체험 ↔ 외부** — 쇼케이스의 문서 생성 · CSV · ICS · ZIP 은 브라우저 안에서 끝난다. 외부 전송 0건이 전제다.
6. **저장소 ↔ 클라우드** — Supabase 공개(anon) 키는 공개 클라이언트용이다. 서비스 키 · RLS 우회는 저장소에 두지 않는다.
7. **GitHub Actions ↔ 배포** — `VERCEL_TOKEN` 은 Repository secret 으로만 쓴다.

## 위협 (Threats · STRIDE)

| STRIDE | 이 제품에서 가장 위험한 위협 | 지금의 통제 |
|---|---|---|
| Spoofing | 공개 anon 키나 MCP 서버 인증 없이 API · 도구에 접근 | 로컬 · 망분리 기본, MCP 서버 OAuth 2.1 · JWT + RBAC 는 계획 · 부분 구현 |
| Tampering | 기록물 본문에 심은 지시문(프롬프트 주입)으로 분류 · 공개 판정 변조, 인덱스 변조 | 모델은 후보만, 확정은 HITL, 감사로그로 변경 이력 추적 |
| Repudiation | 승인 · 재작업 이력이 남지 않아 책임 소재가 사라짐 | 감사로그(CSV/JSON)에 결정 시각 · 게이트 · 사유 · 회차 기록 |
| Information disclosure | PII 원문이 로그 · 오류 메시지 · 생성 문서 · 캐시로 유출, 오류 응답의 내부정보 노출, 쇼케이스에서 기록물 값 외부 전송 | 탐지 즉시 마스킹, 오류 응답 내부정보 비노출(게이트 자기시험), 브라우저 체험 외부 전송 0건 |
| Denial of service | 대용량 입력 · 반복 검색으로 CPU 모드 서버 소진 | Pydantic 검증, `maxlength`, 검색 상위 k 제한 |
| Elevation of privilege | 경로 매개변수로 입력 폴더 밖 파일 읽기 · 덮어쓰기, pickle 언피클로 코드 실행 | CPU 인덱스 pickle 제거 · JSON 저장, 구형 파일은 제한 언피클러, 업로드 형식 검증 |

## 비밀 관리 (Secrets)

- 저장소에는 비밀 키가 없다. 실행에 필요한 키는 **`.env`** 에만 두고 `.env` 는 `.gitignore` 로 커밋하지 않는다(`.env.example` 에는 이름만).
- CI 에서는 GitHub Actions **Repository secret**(`VERCEL_TOKEN`)만 쓴다.
- 비밀 · 개인정보 스캔: CI 의 TruffleHog(확인된 비밀) · Semgrep · Trivy · PII 패턴 검색, 저장소에는 `agentic-repo-standard` 의 RS-10(문서 · 레시피 · AGENTS 에 키 · 주민번호 · 휴대전화 0).
- `api/app.py` 의 Supabase anon 키는 공개 클라이언트용 식별자다 — service role 키 · 데이터베이스 비밀번호 · OAuth secret 은 절대 커밋하지 않는다.
- 로그 · 오류 메시지 · 생성 문서에 키와 개인정보 원문을 남기지 않는다. 테스트 · 재현에는 가짜 데이터만 쓴다.

## 제보하는 방법

| 경로 | 주소 |
|---|---|
| **GitHub 비공개 제보** (권장) | 저장소 → **Security** 탭 → **Report a vulnerability** → https://github.com/changgi/nara-ai-project/security/advisories/new |
| **메일** | **chgsong@naver.com** — 제목 앞에 `[SECURITY]` |

담아 주시면 좋은 것:

- 무엇이 문제인지 한 줄 요약, 영향받는 경로(예: `api/search.py`, `src/pii/`, `docs/index.html`의 브라우저 체험)
- 재현 방법 — **실제 기록물·개인정보는 넣지 말고** 가짜 데이터로
- 영향(정보 노출·위조·실행·서비스 거부)과 확인한 환경(Python/Node 판본, 로컬·Vercel)

## 다루는 범위

| 범위 안 | 범위 밖 |
|---|---|
| `src/`의 검색·분류·PII·공개 심사 로직 | 이 저장소를 배포한 사람의 계정·환경 설정 |
| `api/` FastAPI 서버(입력 검증·경로·오류 메시지) | Vercel·GitHub 플랫폼 자체의 결함(각 서비스에 알려 주세요) |
| `public/`·`static/`·`docs/`의 브라우저 체험(외부 전송 0건 전제) | 외부 LLM·모델 제공자의 서비스 |
| `harness/`의 파이프라인·평가 스크립트 | 시연용 가짜 데이터의 내용 정확성(문서 이슈로) |

특히 관심 있게 보는 것:

- **개인정보 노출**: 탐지·비식별 과정에서 원문 개인정보가 로그·오류 메시지·생성 문서·캐시로 새는 경우. 마스킹이 풀리는 경우.
- **브라우저 체험의 외부 전송**: 쇼케이스가 "외부 전송 0건"을 전제로 동작합니다. 어떤 경로로든 기록물 값이 밖으로 나가면 중대한 문제로 봅니다.
- **프롬프트 주입**: 기록물 본문에 심긴 지시문이 판정·분류를 바꾸는 경우(도구·모델 경계를 넘는 실행 포함).
- **경로·파일 접근**: 입력 폴더 밖 파일을 읽거나 덮어쓰는 경우, 업로드 파일 형식 검증 우회.
- **비밀 키**: 저장소에 키가 없어야 합니다. `.env.example`에 실제 값이 들어간 것을 발견하면 즉시 알려 주세요.

## 이 저장소에 없는 것

- **실제 기록물이 없습니다.** 데모·시험 데이터는 모두 가짜입니다. 실제 기록물이나 개인정보가 섞여 들어간 것을 발견하면 즉시 알려 주세요 — 바로 내리겠습니다.
- **API 키가 없습니다.** 저장소에는 어떤 비밀도 두지 않습니다. 실행에 필요한 키는 `.env`(커밋 금지)에만 둡니다.

## 응답

| 단계 | 목표 |
|---|---|
| 접수 확인 | 3일 안 |
| 영향·심각도 1차 판단 | 7일 안 |
| 고침·배포 | 심각도에 따라 — 개인정보 노출·외부 전송은 우선 |
| 공개 | 고침이 배포된 뒤, 제보자와 시점을 합의해 공개 |

혼자 운영하는 저장소라 위 기간을 넘길 수 있습니다. 넘길 것 같으면 먼저 알려 드립니다.

## 신고자 보호

선의로 제보해 주신 분에게 법적 조치를 취하지 않습니다. 다만 **다른 사람의 기록물·개인정보를 열람·보관·공개하는 행위**, 서비스 중단, 실제 기관 시스템에 대한 침해 시도는 이 보호에 포함되지 않습니다. 재현은 **본인이 만든 가짜 데이터와 로컬 환경**에서 해 주세요.

## 알려진 제약(취약점 아님)

- 판정·요약·판독은 **초안**입니다. 법적 효력은 원문과 소관 기관의 해석에 있습니다.
- CPU 모드(TF-IDF+BM25)는 GPU 모드보다 검색 품질이 낮습니다 — 이는 결함이 아니라 설계입니다.
- 외부 기관 API의 지연·차단은 이 저장소의 결함이 아닙니다. 다만 그 때문에 개인정보가 로그에 남는 경우는 알려 주세요.

---

### English summary

Please report vulnerabilities **privately** — GitHub **Security → Report a vulnerability** (https://github.com/changgi/nara-ai-project/security/advisories/new) or **chgsong@naver.com** with `[SECURITY]`. In scope: the Python core (search, classification, PII, disclosure review), the FastAPI service, the zero-egress browser demo, and the harness scripts. Highest severity: personal data leaking into logs, error messages or generated documents; any record value leaving the browser; prompt injection from document text that changes a decision. Out of scope: platform defects (Vercel, GitHub) and third-party model providers. Acknowledgement within 3 days, initial assessment within 7. Never include real records or personal data — use synthetic data. Good-faith reports will not lead to legal action.
