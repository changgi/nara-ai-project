# NARA-AI에 기여하기

이 저장소는 **AI 기반 국가기록물 지능형 검색·분류·활용 체계**의 참조 구현입니다. 검색(자연어 → 시맨틱), BRM 기반 분류, 메타데이터·NER, OCR 교정, 개인정보 탐지·비식별, 공개 적합성 판단(HITL 4게이트)을 실제로 돌려 볼 수 있는 코드와, 국가기록원 쇼케이스(GitHub Pages · Vercel)가 함께 들어 있습니다.

> English summary at the bottom.

## 1. 무엇이 들어 있나

| 폴더 | 무엇 |
|---|---|
| `src/` | Python 코어 — 검색(`search/`), 분류(`classify/`), 메타데이터, OCR, PII, 공개 심사, 감사로그 |
| `api/` | FastAPI 서버(Vercel 서버리스) — `/search`, `/classify`, `/pii`, `/docs` |
| `public/` · `static/` · `docs/index.html` | 쇼케이스(GitHub Pages): 11단계 파이프라인 · 브라우저 체험 · KO/EN 전환(`?lang=en`) |
| `harness/` | TypeScript 하네스 — 파이프라인 점검·평가·보고서(`npx tsx harness/harness.ts …`) |
| `tests/` | `tests/unit` · `tests/integration` (pytest) |
| `scripts/` | 데이터 인덱싱, OS별 설치·실행 스크립트 |
| `docs/prd` · `docs/tdd` | 기획서(PRD) · 기술설계(TDD) |

## 2. 설치

**Windows**

```bat
setup.bat                                      :: 1. 초기 설정 (Python·패키지·.env)
python scripts\data\index_demo_data.py         :: 2. 데모 데이터 30건 인덱싱
run_cpu.bat                                    :: 3. 서버 (CPU 모드)
```

**Linux / macOS**

```bash
bash scripts/linux/setup.sh                    # 1. 초기 설정
python3 scripts/data/index_demo_data.py        # 2. 데모 데이터
bash run.sh --cpu                              # 3. 서버 (CPU 모드) · GPU는 --cpu 빼고
```

- 접속: `http://localhost:8080` (웹 UI) · `http://localhost:8080/docs` (API 문서)
- 환경 점검: `python run.py --check` — GPU(B200/H100/RTX)·ROCm·CPU를 자동 감지합니다.
- 설정값은 `.env.example`을 복사해 `.env`로 만듭니다. **`.env`는 커밋하지 않습니다.**

Node 쪽(하네스·시험)은 Node 20 이상:

```bash
npm ci
npm test          # vitest
npm run lint      # eslint src/
```

## 3. 시험

```bash
python run.py --test           # 단위 시험 (pytest tests/unit, 네트워크 시험 제외)
python -m pytest tests/unit -q # 같은 것을 직접
python run.py --demo           # 검색 + PII + OCR + 벤치마크 한 번에
npm test                       # TypeScript 하네스 시험
npx tsx harness/harness.ts check
```

CI(`.github/workflows/ci.yml`)는 Python 쪽 `ruff check`·`ruff format --check`·`mypy`·`pytest`, TypeScript 쪽 `tsc --noEmit`, 그리고 보안 스캔(Semgrep·Trivy·TruffleHog)과 **주민등록번호 패턴 검사**를 돌립니다. **PR은 CI가 초록이어야** 합칩니다.

## 4. 고칠 때 지킬 것

- **UTF-8 고정.** 파일은 항상 UTF-8로 읽고 씁니다(`encoding='utf-8'`). 한국어 Windows 기본 인코딩(cp949)에서도 돌아가야 합니다.
- **실제 기록물을 넣지 않습니다.** 예제·시험 데이터는 **가짜**로 만듭니다. 실제 기록물로 확인해야 할 때는 개인정보를 지운 사본을 쓰고, 그 사실을 PR에 적습니다.
- **사람의 결정을 대신하지 않습니다.** 판정은 근거와 함께 **초안**으로 내고, 공개·폐기·이관은 사람이 결정합니다(HITL G1~G4). 자동 확정 문구를 넣지 않습니다.
- **화면은 두 언어.** 새 문구를 넣으면 `?lang=en`에서도 보이는지 확인합니다. 자료 값(기록물 제목·BRM 단위과제명)은 원문 표기를 유지합니다.
- **개인정보는 화면 밖으로 나가지 않게.** 브라우저 체험은 모든 계산을 브라우저 안에서 하고 외부 전송 0건을 유지합니다. 새 기능이 서버로 보내야 한다면 PR에 무엇을 왜 보내는지 적어 주세요.
- **`.github/workflows/`·`vercel.json`은 함부로 고치지 않습니다.** 필요하면 이유를 PR에 적어 주세요.

## 5. PR · 이슈

| 무엇 | 어떻게 |
|---|---|
| **버그·오분류** | 이슈 — 입력(가짜 데이터), 나온 결과, 기대한 결과, 환경 |
| **법령·지침이 바뀌었습니다** | 이슈 — 법령 이름·조문·시행일·원문 링크 |
| **기능 제안** | 이슈 — 누가(어떤 기관·역할) 어떤 일을 하다가 막히는지부터 |
| **코드·문서 고침** | `master`에서 브랜치를 따서 PR. 본문에 ① 무엇을 ② 왜 ③ 어떻게 확인했는지(시험 결과) |
| **보안 문제** | 공개 이슈 대신 [SECURITY.md](SECURITY.md) |

커밋 메시지는 `feat(search): …`, `fix(pii): …`, `docs(readme): …`처럼 **종류(범위): 무엇을**로 씁니다. PR은 작게 하나씩 주세요.

## 6. 연락

- 메일: **chgsong@naver.com**
- 저장소: https://github.com/changgi/nara-ai-project
- 이용 조건: 코드 MIT, 문서 CC BY 4.0 — [NOTICE.md](NOTICE.md)

기여해 주신 내용은 같은 조건(MIT · CC BY 4.0)으로 공개됩니다.

---

### English summary

`nara-ai-project` is a reference implementation of AI-assisted search, classification, metadata, OCR correction, PII detection and disclosure review for Korean public records, plus a bilingual (KO/EN) showcase. **Setup:** `setup.bat` on Windows or `bash scripts/linux/setup.sh`, then `python scripts/data/index_demo_data.py` and `run_cpu.bat` / `bash run.sh --cpu`; the app serves at `localhost:8080` with API docs at `/docs`. **Tests:** `python run.py --test` (pytest, network tests excluded), `npm test` (vitest), `npx tsx harness/harness.ts check`; PRs must pass CI (ruff, mypy, pytest, tsc, Semgrep/Trivy/TruffleHog, Korean PII pattern scan). **Rules:** UTF-8 everywhere, never commit real records or personal data (use synthetic data), keep human-in-the-loop decisions human, keep the browser demo's zero-egress behaviour, and keep both KO and EN working. Security reports: [SECURITY.md](SECURITY.md). Contact: **chgsong@naver.com**. Contributions are published under MIT (code) and CC BY 4.0 (docs).
