# NARA-AI v1.0

**AI 기반 국가기록물 지능형 검색 / 분류 / 활용 체계**

행정안전부 / 국가기록원 | GPU: NVIDIA B200 16~32장 | 기간: 2027~2028

> "국민을 위한, 국민에 의한, 국민에게 혜택이 돌아가는" AI 기록물 관리 시스템

## 라이브

| 구분 | 주소 | 내용 |
|---|---|---|
| **쇼케이스 (GitHub Pages)** | https://changgi.github.io/nara-ai-project/ | 아키텍처 · 11단계 파이프라인 · MCP 47도구 · **브라우저 내 검색/분류/개인정보 탐지 체험** |
| **데모 앱 (Vercel)** | https://nara-ai-project.vercel.app | 웹 UI (검색 / PII / OCR 교정) · API 문서 `/docs` |

쇼케이스의 체험판은 실제 Vercel 인스턴스 API를 호출합니다 (CPU 모드 · 샘플 기록 25건).
일괄 판정 결과는 브라우저 안에서 CSV(UTF-8 BOM), **종합 검토 보고서(.doc)**, **공문서 보고서(.doc)**, **이관 사전 점검 체크리스트(.doc)**, **공개·이관 통합 브리핑(.doc)**, **처리과 기록물관리 담당자 인수인계 매뉴얼(.doc)** 으로 내려받을 수 있습니다 — Word 호환 HTML(A4)에 문서번호 · 작성일시(KST)를 담고, 생성 중 외부 전송은 0건입니다. 종합 검토 보고서는 문서별 BRM Top 3 후보 · 개인정보 탐지·비식별 현황 · 공개여부 판정 · 4대 HITL 게이트 검토 상태를 공개여부·보존기간 분포와 함께 한 문서에 모읍니다. 공개·이관 통합 브리핑은 기록관장·기관 보고용으로 공개여부 요약 · 제9조 제1항 비공개 사유×보존기간 교차표 · 사유별 근거 · 이관·평가 일정 · 문서별 통합 현황 · 조치 요청을 한 건에 모읍니다. 인수인계 매뉴얼은 처리과 담당자 교체 시 넘길 **인계 목록**(문서별 분류·비식별·공개·보존기간·이관 판정과 다음 법정 기한) · **미확정 G1~G4 대기 건** · **법정 기한**(기록관 이관 · 영구기록물관리기관 이관 · 보존가치 평가) · **인계·인수 확인과 결재란**을 담습니다.
결과 표 위의 **판정 분포 요약 바**는 공개·부분공개·비공개와 보존기간(영구~3년) 분포를 100% 누적 막대와 건수·비율로 보여 주고, 막대 조각이나 범례를 누르면 그 조건의 기록물만 표·CSV·세 문서에 남깁니다. 일괄 실행 중·후에 즉시 갱신되며 HITL G3·G4 승인값이 있으면 확정값을 반영합니다.
결과 표 아래의 **보존기간·이관 예정 일정표**는 생산연도와 보존기간으로 **기록관 이관(시행령 제32조① · 기산일부터 2년 범위 내) · 영구기록물관리기관 이관(제40조① · 보존기간 30년 이상은 기산일부터 5년이 경과한 다음 연도 중 · 2026년 8월 25일 개정으로 10년→5년) · 보존가치 평가·폐기(제53조①②)** 도래일을 계산해 건별로 보여 주고, 기한 지남·90일 내·1년 내 일정을 한눈에 모읍니다. 같은 일정은 **📅 일정 캘린더(.ics)** 로 한 번에 내려받아 Outlook·Google·Apple 캘린더에 그대로 넣을 수 있습니다 — RFC 5545 표준 UTF-8(CRLF) 파일을 브라우저 안에서 만들고(일정별 종일 VEVENT · 7일 전·1일 전 알림), 외부 전송은 0건입니다.
HITL 게이트(G1~G4)의 승인·보완 이력은 **감사로그(.csv / .json)** 로 한 번에 내려받습니다 — 결정 시각(KST·ISO 8601) · 게이트 · 관련 법령 · 결정 사유 · 재작업 회차를 담고, CSV는 엑셀 한글 호환 UTF-8 BOM입니다.
결과 표의 **🔐 비공개 사유 × 보존기간 교차 요약**은 정보공개법 제9조 제1항의 8개 비공개 사유와 보존기간(영구~1년)을 교차해 사유별·보존기간별 건수를 한 표로 보여 줍니다. 비공개·부분공개 건만 셈하고, 제6호(개인에 관한 사항)는 개인정보 탐지 결과로, 나머지 사유는 제목·본문·판정 근거의 근거 어휘로 후보를 표시하며, 한 기록물이 여러 사유에 해당하면 중복으로 셉니다. 사유를 확인하지 못한 비공개 건은 **사유 미확인**으로 따로 모아 G3 재검토 대상으로 표시합니다(30년 공개 원칙 미도달과 구분). 사유·칸을 누르면 해당 기록물과 근거가 펼쳐지고, 390px에서는 사유별 카드형으로 바뀝니다.

## 빠른 시작 (Quick Start)

### Windows
```
setup.bat                                    # 1. 초기 설정
python scripts\data\index_demo_data.py       # 2. 데모 데이터 (30건)
run.bat                                      # 3. 서버 시작 (GPU)
run_cpu.bat                                  # 3. 서버 시작 (CPU)
```

### Linux / macOS
```bash
bash scripts/linux/setup.sh                  # 1. 초기 설정
python3 scripts/data/index_demo_data.py      # 2. 데모 데이터
bash run.sh                                  # 3. GPU 모드
bash run.sh --cpu                            # 3. CPU 모드
```

### 브라우저 접속
```
http://localhost:8080       웹 UI (검색 / PII 탐지 / OCR 교정)
http://localhost:8080/docs  API 문서 (Swagger)
```

## 주요 기능

| 기능 | 설명 | 성능 목표 |
|------|------|----------|
| 자연어 검색 | 국가기록물 시맨틱 검색 (TF-IDF + BM25 + Dense + Graph) | Recall@10 >= 0.90 |
| 기록물 분류 | BRM 업무기능 자동 매핑 | F1 >= 0.92 |
| 메타데이터 생성 | 제목/요약/키워드/NER 자동 추출 | ROUGE-1 >= 0.85 |
| OCR 디지털화 | 3모델 앙상블 (Qwen3-VL + PaddleOCR + TrOCR) | CER <= 3%/7%/10% |
| 비밀해제 심사 | PII 탐지 + 공개 적합성 평가 (HITL 필수) | Precision >= 0.95 |
| OCR 후처리 | 도메인 교정, 한자 병기, 날짜 정규화 | - |

## 하드웨어 자동 감지

```bash
python run.py --check
```

| GPU | VRAM | 추천 모델 | 양자화 |
|-----|------|---------|--------|
| B200 | 192GB | 8B | none |
| H100 | 80GB | 8B | none |
| RTX 5090 | 32GB | 8B | none |
| RTX 4060 | 8GB | 3B | int8 |
| RTX 3060 | 12GB | 3B | int8 |
| CPU only | - | TF-IDF+BM25 | - |

AMD ROCm, Intel oneAPI, Apple Silicon도 자동 감지됩니다.

## 기술 스택

- **LLM**: EXAONE 3.5 8B (QLoRA+DoRA SFT/DPO)
- **OCR**: Qwen3-VL 8B + PaddleOCR-VL + TrOCR 앙상블
- **검색**: Milvus 2.6 (BGE-M3-Korean 1024d) / CPU: TF-IDF + BM25
- **그래프**: Cloud Spanner Property Graph (RiC-CM 1.0)
- **에이전트**: LangGraph 오케스트레이터 + 5개 MCP 서버 (47 도구)
- **서빙**: vLLM + FastAPI
- **인프라**: Docker + Kubernetes + Prometheus + Grafana

## 프로젝트 구조

```
nara-ai-project/
├── .claude/           하네스 (에이전트 5 + 스킬 6)
├── api/               FastAPI 웹 서버 + 내장 UI
├── config/            설정 (hardware_profiles, settings, training)
├── src/
│   ├── agents/        AI 에이전트 6개
│   ├── mcp-servers/   MCP 서버 5개 (47 도구)
│   ├── ocr/           OCR 앙상블 + 후처리
│   ├── search/        Milvus + RAG + 임베딩 + CPU 검색
│   ├── pipeline/      11단계 파이프라인
│   └── standards/     RiC-CM 1.0
├── infra/             Docker + K8s + Prometheus
├── tests/             99 테스트
├── scripts/           Windows bat + Linux sh
└── docs/              TDD + PRD
```

## 법률 준수

- **AI 기본법** (2026.1): HITL 4개, 감사추적, 설명가능성
- **ISMS-P** (2027.7): JWT+RBAC, PII 6종 탐지, 4중 보안스캔
- **N2SF**: 에어갭 네트워크 (Docker internal + K8s NetworkPolicy)
- **공공기록물법**: 제6/33/34/35/38조, 비밀해제 HITL, 폐기 2인 승인

## 디자인 · 접근성

쇼케이스는 「AI 디자인 17선」 자동 감사(`scripts/design_17_audit.py`, 1920×1080 · 390×844)에서 **100/100 (A+)** 입니다.

| 항목 | 기준 | 결과 |
|---|---|---|
| 가로 넘침 | 0px (1920·390) | 0px · 8종 뷰포트(360~1920) 전부 0px |
| 콘솔·페이지 오류 | 0건 | 0건 |
| 타이포 위계 | H1/본문 ≥ 1.6 | 60px / 15px · 본문 14.5~16px |
| 푸터 | 링크·출처·버전·저작권 | 체험·문서·저장소·고지 출처 + `© 2026` · `v1.0.1` |
| 모션 | `prefers-reduced-motion` 실제 감축 | 감축 시 애니메이션 136 → 0 · 레이아웃 트랜지션 0 |
| 터치 타겟 | 44px 이상 | 73개 중 73개 (100%) |
| 명도 대비 | WCAG AA 4.5:1 | 430개 중 430개 (100%) |
| 모바일 MCP | 1080px 이하 카드형 전환 | `.mcp.json`/CLI 1클릭 복사 + 복사 완료 토스트 |

## 명령어

```bash
python run.py --check       환경 점검 (GPU/CPU/OS 자동 감지)
python run.py --demo        전체 데모 (검색 + PII + OCR + 벤치마크)
python run.py --test        테스트 실행 (99개)
python run.py --server      웹 서버 시작
python run.py --cpu         CPU 전용 모드
python run.py --benchmark   벤치마크
```

## 라이선스

이 프로젝트는 대한민국 국가기록원의 AI 기반 국가기록물 관리 시스템입니다.
