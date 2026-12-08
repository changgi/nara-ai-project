# 보안 정책 · 취약점 제보

NARA-AI는 **국가기록물**을 다루는 참조 구현입니다. 다루는 자료의 성격상, 결함 하나가 곧 개인정보 노출이나 기록물 훼손으로 이어질 수 있습니다. 공개 이슈 대신 아래 **비공개 경로**로 알려 주세요.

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
