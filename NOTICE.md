# NOTICE — 라이선스 범위와 제3자 고지

이 저장소는 **MIT 라이선스**입니다. `LICENSE` 파일에는 MIT 전문만 두었습니다(GitHub가 `MIT`로 인식하도록). 이 문서는 그 MIT가 **무엇에** 적용되고 무엇에 적용되지 않는지, 그리고 빌려 쓰는 외부 자료를 모은 것입니다.

## 1. 무엇이 MIT인가

| 대상 | 적용 |
|---|---|
| **코드** — `src/`, `api/`, `harness/`, `scripts/`, `run.py`, `tests/` | **MIT** (`LICENSE`) |
| **문서** — `README.md`, `docs/**/*.md`, `CLAUDE.md`, 기획·설계 문서(`docs/prd`, `docs/tdd`) | **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/deed.ko) |
| **화면** — `public/`, `static/`, `docs/index.html`의 쇼케이스(11단계 파이프라인 · 브라우저 체험 · KO/EN) | **MIT** (코드와 같은 조건) |

## 2. MIT가 아닌 것

- **`docs/fonts/pretendard-var.woff2`** — Pretendard, **SIL Open Font License 1.1**. 폰트 파일을 다시 배포할 때는 OFL 조건을 따르세요(글꼴 이름 변경 금지 등).
- **`docs/NARA-AI-과제기획서.pptx`의 기관명·표장** — 행정안전부·국가기록원의 이름과 표장은 각 기관의 것을 그대로 인용한 것이며, 이 라이선스로 재사용을 허락하는 대상이 아닙니다.
- **인용한 법령·지침의 원문** — 「공공기록물 관리에 관한 법률」, 국가기록원 「기록물관리 지침」 등은 **인용·요약**만 했습니다.

## 3. 데모 데이터

- `scripts/data/index_demo_data.py`의 **샘플 기록물 30건**과 `data/db/`의 인덱스는 **시연용으로 새로 쓴 가짜·요약 데이터**입니다. 실제 기관의 기록물 원문이나 개인정보가 아닙니다.
- `data/test/*.jsonl`의 시험 데이터도 같은 성격입니다.
- 실제 기록물을 넣어 시험할 때는 **본인이 책임질 수 있는 환경**에서, 개인정보를 지운 사본으로 하세요. 이 저장소에는 실제 기록물을 올리지 않습니다.

## 4. 실행할 때 쓰는 외부 소프트웨어·모델

저장소에 넣지 않고, 설치·실행 환경에서 각자의 라이선스를 따르는 것들입니다.

| 소프트웨어·모델 | 쓰는 곳 | 라이선스 |
|---|---|---|
| FastAPI · Uvicorn · Pydantic · httpx · PyYAML | API 서버(`api/`) | MIT · BSD · Apache-2.0 |
| `@modelcontextprotocol/sdk` · `express` · `zod` | MCP·하네스(TypeScript) | MIT |
| `@anthropic-ai/sdk` | 하네스의 LLM 호출 | MIT |
| sentence-transformers · BGE-M3-Korean | 의미 검색(선택) | Apache-2.0 · 모델 카드 조건 |
| Qwen3-VL · PaddleOCR · TrOCR | OCR 앙상블(선택) | 각 모델 카드의 라이선스(일부 비상업 조건 포함) — **상업 이용 전 모델 카드를 확인하세요** |
| scikit-learn · rank-bm25 계열 | TF-IDF · BM25 검색 | BSD · Apache-2.0 |

## 5. 문의

라이선스·인용·재배포에 관해 애매한 점은 **chgsong@naver.com**으로 알려 주세요.

---

### English summary

**MIT** for code (`LICENSE` holds the plain MIT text so GitHub detects `MIT`); documentation and design notes are **CC BY 4.0**. Not covered: the bundled **Pretendard** font (SIL OFL 1.1), the institutional names and emblems of 행정안전부 / 국가기록원 quoted in the planning deck, and the full text of statutes and guidelines (quoted, not redistributed). Demo records (30 items) and test data are **synthetic** — no real records or personal data. Runtime dependencies and ML models (FastAPI, MCP SDK, sentence-transformers/BGE-M3, Qwen3-VL, PaddleOCR, TrOCR) are not vendored and keep their own licenses; some model cards carry non-commercial terms. Contact: **chgsong@naver.com**.
