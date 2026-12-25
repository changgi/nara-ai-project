---
name: verify
description: "nara-ai 변경이 실제로 동작하는지 E2E로 확인한다. 빌드 → 실행 → 실제 요청 → 수치 목표 비교. 테스트·타입 검사만으로 통과라고 말하지 않는다."
---

# verify — 실제로 돌려서 확인한다

변경을 끝냈다고 말하기 전에 이 스킬을 쓴다. 절차와 수치는 같은 폴더의 `verify.recipe.json` 에 있다.

## 규칙

1. 레시피의 `build` → `launch` → `checks` 순서대로 **실제로 실행**한다. 단위 테스트 · 타입 검사만으로 대신하지 않는다.
2. 한 번에 돌리려면: `python3 <툴킷>/skills/agentic-repo-standard/scripts/repo_standard.py run --project .`
3. **건너뜀(skip)은 통과가 아니다.** 서버가 안 떴거나 확인을 못 했으면 FAIL 로 보고한다.
4. `budgets` 의 숫자 목표(`ready_ms`)를 넘으면 FAIL 이다. 못 잰 목표(`ci_p90_minutes`)는 «못 쟀다» 고 적는다.
5. 실패하면 고치고 `checks` 를 다시 돌린다. 결과는 `verify-report.json` 에 남는다.

## 이 저장소의 레시피 (nara-ai · python-api)

| 단계 | 명령 | 통과 조건 |
|---|---|---|
| build 1 | `python3 -m pip install --disable-pip-version-check -q -r requirements.txt` | 종료 코드 0 |
| build 2 | `python3 -m compileall -q api config src scripts` | 종료 코드 0 |
| launch | `python3 -m uvicorn api.app:app --host 127.0.0.1 --port 8080` → `http://127.0.0.1:8080/health` | 30초 안 HTTP 200 |
| health-ok | `GET /health` | `"status":"ok"` |
| home-200 | `GET /` (앱 UI `public/index.html`) | HTTP 200 |
| status-contract | `GET /status` | `"pipeline_stages":11` |
| search-cpu | `POST /search` `{"query":"국무회의 회의록","top_k":3}` | `"mode":"cpu"` (커밋된 CPU 인덱스) |
| pii-mask | `POST /pii/detect` 가짜 이메일 1건 | `pii_count == 1` 이고 `masked_content` 에 `@` 없음 |
| doc-sync-gate | `python3 scripts/verify_doc_sync.py --gate` | `판정: 통과` (문서 수치 ↔ 코드 3/3) |
| gate-selftest | `python3 scripts/gate_selftest.py` | `실패 0` (결함 4종 주입 시 실제로 멈춤) |

- `budgets`: `ready_ms` 5000(실행 → health 준비까지, 실측값은 `verify-report.json`), `ci_p90_minutes` 5(아직 못 잼 — CI 실행 시간이 쌓이면 비교한다).
- 확인 요청의 개인정보는 **가짜 값**만 쓴다. 레시피에 주민등록번호 · 휴대전화 모양의 값을 넣지 않는다(RS-10).
- 이 레시피는 CPU 모드(TF-IDF+BM25) 기준이다. GPU 모드(Milvus·vLLM)는 별도 환경이 필요하다.

## 이 저장소의 알려진 테스트 상태

- `python3 -m pytest tests/unit -q` — 103개 중 3개가 환경에 따라 실패한다(변경 전부터).
  - `test_search_rag.py::TestOrchestratorGraph` 2개: `langgraph-checkpoint-sqlite` 패키지가 없으면 import 오류(CI 는 langgraph 미설치라 skip).
  - `test_hardware_detection.py::TestVLLMConfig::test_legacy_get_serving_configs`: GPU·torch 가 없는 CPU 기기에서는 `get_serving_configs()` 가 `{}` 를 돌려줘 실패.
- 그래서 레시피의 `checks` 는 저장소가 자체로 보증하는 게이트(`doc-sync-gate` · `gate-selftest`)와 실제 HTTP 요청으로 둔다. 위 3개를 고치면 `pytest tests/unit -q` 를 check 로 추가한다.

## 수치 목표

`budgets` 는 레시피를 고칠 때만 바꾼다. 바꾸면 이유를 한 줄 적는다.
