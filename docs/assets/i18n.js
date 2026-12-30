/* ─────────────────────────────────────────────────────────────
   NARA-AI · 한국어 / English 전환 레이어
   - 페이지 상단 KO / EN 토글로 핵심 대시보드와 안내 문구를 영문으로 전환합니다.
   - 원문(한국어)은 DOM 노드에 그대로 보존했다가 KO로 되돌리면 복원합니다.
   - 기록물 제목·BRM 단위과제명·마스킹 본문 같은 '자료 값'은 원문 표기를 유지합니다.
   - 문자열 조립만 하며 어디에도 전송하지 않습니다.
   ───────────────────────────────────────────────────────────── */
(function () {
  "use strict";

  var KEY = "nara-lang";
  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, OPTION: 1 };
  var ATTRS = ["placeholder", "title", "aria-label"];
  var current = "ko";
  var applying = false;
  var observer = null;

  /* ══════════════════ 문장 사전 (정확히 일치하는 문자열) ══════════════════ */
  var EN = {
    /* ── 머리글 · 내비게이션 ── */
    "라이브 데모": "Live demo",
    "일괄 처리": "Batch",
    "HITL 게이트": "HITL gates",
    "아키텍처": "Architecture",
    "파이프라인": "Pipeline",
    "성능·준수": "Quality",
    "실측": "Measured",
    "망분리": "Air-gapped",
    "실측 — 표본과 한계를 붙인 숫자": "Measured — numbers with sample and limits",
    "망분리·폐쇄망에서 도는 길": "Running inside an air-gapped network",
    "배포 인스턴스에 직접 요청해 받은 값입니다(2026-12-14). 측정 스크립트 bench/api_bench.py와 원자료 JSON을 저장소에 함께 두었습니다.":
      "Values returned by the deployed instance (2026-12-14). The measurement script bench/api_bench.py and its raw JSON are committed with the repository.",
    "외부 API에 기대지 않는 구조입니다. 모델(EXAONE·OCR 앙상블)이 기관 서버 안에서 돌고, 원문은 나가지 않습니다.":
      "Nothing depends on an external API. The models (EXAONE, OCR ensemble) run on the institution's own server and source records never leave it.",
    "시작하기": "Get started",
    "메뉴": "Menu",
    "본문으로 건너뛰기": "Skip to content",
    "라이브 앱 열기 ↗": "Open live app ↗",
    "NARA-AI 홈": "NARA-AI home",
    "맨 위로": "Back to top",
    "이어서 보기": "Continue",
    "법령 근거 챗봇 ↗": "Statute chatbot ↗",
    "보존기간 판정 ↗": "Retention decision ↗",
    "사업 개요": "Project outline",
    "검색": "Search",
    "근거 키워드": "evidence keywords",
    "정보공개법 제9조 제1항 비공개 사유별·보존기간별 기록물 수": "Records by disclosure exemption (Act art. 9(1)) and retention period",
    "보존기간·이관 예정 일정표": "Retention and transfer schedule",
    "주요 섹션": "Main sections",

    /* ── 히어로 ── */
    "공공기록물 AI 활용 체계 · 프로토타입 v1.0": "AI for public records · prototype v1.0",
    "훼손된 문서의 판독부터 업무기능 분류, 개인정보 탐지, 의미 기반 검색까지. 11단계 파이프라인과 5개 MCP 서버 47개 도구로 기록관리 업무 전체를 잇는 국가기록물 지능화 체계입니다.":
      "From reading damaged documents to functional classification, personal-data detection, and semantic search. An intelligent national-records system that connects the whole records workflow with an 11-stage pipeline and 47 tools across 5 MCP servers.",
    "브라우저에서 바로 체험": "Try it in your browser",
    "Vercel 데모 앱 ↗": "Vercel demo app ↗",
    "라이브 인스턴스 상태": "Live instance status",
    "확인 중…": "checking…",
    "응답 시간": "Response time",
    "샘플 기록": "Sample records",
    "CPU 인덱스": "CPU index",
    "BRM 분류체계": "BRM taxonomy",
    "이 패널은 실제 배포 인스턴스에 요청해 받은 값입니다. 데모는 GPU 없이 CPU 검색(TF-IDF + BM25 하이브리드)으로 동작하며, 아래 체험판도 같은 API를 호출합니다.":
      "This panel shows values returned by the deployed instance. The demo runs CPU search (TF-IDF + BM25 hybrid) without a GPU, and the playground below calls the same API.",

    /* ── 01 역량 ── */
    "기록관리 업무의 여섯 가지 접점": "Six touchpoints in records management",
    "판독·분류·기술·심사·검색·품질. 각 단계는 독립된 에이전트이면서 하나의 파이프라인으로 연결됩니다.":
      "Reading, classifying, describing, appraising, searching, quality. Each stage is an independent agent, joined into one pipeline.",
    "자연어 검색": "Natural-language search",
    "“일제강점기 토지조사 관련 문서”처럼 업무 용어로 물으면 제목·본문·분류를 함께 보고 후보를 올립니다. 하이브리드 랭킹으로 정확도와 재현율을 동시에 잡습니다.":
      "Ask in working language — “records on the colonial-era land survey” — and it looks at titles, text and classification together. Hybrid ranking lifts precision and recall at once.",
    "BRM 자동 분류": "Automatic BRM classification",
    "정부기능별분류체계 17,634개 노드에 문서를 매핑합니다. 키워드가 아니라 정책분야 → 소기능까지 경로로 근거를 제시합니다.":
      "Maps each document to one of 17,634 BRM nodes. It shows the evidence as a path from policy area down to the unit task, not just keywords.",
    "OCR 3모델 앙상블": "3-model OCR ensemble",
    "Qwen3-VL·PaddleOCR·TrOCR의 결과를 교차 검증하고, 한자 병기·날짜 정규화·도메인 사전으로 후처리합니다.":
      "Cross-checks Qwen3-VL, PaddleOCR and TrOCR, then post-processes with Sino-Korean glossing, date normalisation and a domain dictionary.",
    "메타데이터 자동 생성": "Automatic metadata",
    "제목·요약·키워드·개체명을 한 번에 뽑아 기록물 기술(description) 초안을 만듭니다. 사람이 다듬는 것을 전제로 합니다.":
      "Drafts archival description — title, scope, keywords, entities — in one pass, on the premise that a person refines it.",
    "비밀해제 심사 보조": "Declassification review support",
    "개인정보 6종을 탐지하고 공개 적합성을 법령 근거와 함께 제시합니다. 최종 결정은 반드시 기록물관리 전문가가 합니다.":
      "Detects six categories of personal data and weighs disclosure against the statutory basis. The final decision always rests with the records manager.",
    "품질·보안 게이트": "Quality and security gates",
    "6항목 품질 검증과 4중 보안 스캔을 통과해야 다음 단계로 넘어갑니다. 모든 판단은 감사 추적이 남습니다.":
      "Nothing moves on until it passes six quality checks and a four-layer security scan. Every decision leaves an audit trail.",

    /* ── 02 라이브 데모 ── */
    "설치 없이, 지금 이 화면에서": "No install — right here, right now",
    "아래 체험판은 배포된 API를 그대로 호출합니다. 검색·분류·개인정보 탐지를 직접 눌러 확인해 보세요.":
      "The playground calls the deployed API directly. Try search, classification and personal-data detection yourself.",
    "데모 종류": "Demo",
    "검색": "Search",
    "분류": "Classify",
    "개인정보 탐지": "PII detection",
    "찾는 기록": "Records to find",
    "예시 질의": "Example query",
    "예: 국무회의 회의록": "e.g. cabinet meeting minutes",
    "생산 기관 (선택)": "Producing agency (optional)",
    "문서 제목": "Document title",
    "심사할 문서 내용": "Document text to review",
    "분류 실행": "Classify",
    "탐지 실행": "Detect",
    "문서를 넣고": "Paste a document and press",
    "을 누르면 개인정보 유형과 마스킹 결과가 표시됩니다.": "to see the personal-data types and the masked text.",
    "을 누르면 BRM 경로와 근거가 표시됩니다.": "to see the BRM path and its evidence.",
    "분류할 문서의 본문을 붙여넣으세요": "Paste the text of the document to classify",
    "분류는 17,634개 BRM 노드 사전과 키워드·맥락 점수를 함께 사용합니다. 상위 후보와 근거 키워드를 함께 보여 주어 담당자가 검토할 수 있게 합니다.":
      "Classification uses the 17,634-node BRM dictionary together with keyword and context scores, and shows the top candidates with their evidence so a reviewer can judge.",
    "탐지 결과는 비밀해제 심사의 입력값입니다. 공개 여부를 자동으로 결정하지 않으며, 모든 전환은 HITL 게이트를 거칩니다.":
      "Detection results feed the declassification review. Disclosure is never decided automatically; every transition passes an HITL gate.",
    "결과는 데모 인스턴스의 샘플 기록에서 가져옵니다. 점수는 하이브리드 랭킹 정규화 값이며, 실제 시스템에서는 Milvus 벡터 검색과 RiC-CM 그래프 탐색이 함께 사용됩니다.":
      "Results come from the sample records of the demo instance. Scores are normalised hybrid-ranking values; the full system also uses Milvus vector search and RiC-CM graph traversal.",
    "기록물관리 전문요원 배치 현황": "Placement of records-management specialists",
    "국무회의 회의록": "Cabinet meeting minutes",
    "일제강점기 토지대장 디지털화": "Digitised colonial-era land registers",
    "공공기록물 관리 지침 개정안": "Draft revision of public-records guidelines",
    "전자정부 서비스 이용 통계": "E-government service usage statistics",
    "2024년 정부혁신 추진계획": "2024 government innovation plan",
    "일제강점기 토지조사": "Colonial-era land survey",
    "3.1운동 독립선언": "March First independence declaration",
    "세월호 수습 기록": "Sewol ferry recovery records",

    /* ── 03 일괄 처리 ── */
    "다건 공문서 일괄 파이프라인 체험": "Batch pipeline for multiple official documents",
    "공공기관 실무 문서 5건을 한 번에 넣으면 BRM 대›중›소기능 분류, 개인정보 탐지·마스킹, 공개 판정 초안을 문서별로 만들어 표에 정리합니다. 라이브 API에 병렬로 요청하고, 연결이 막히면 내장 실측 스냅숏으로 폴백합니다.":
      "Feed five real-world official documents at once and the system produces BRM large › medium › unit-task classification, personal-data detection and masking, and a draft disclosure decision for each, in a table. Requests run in parallel against the live API, falling back to a built-in measured snapshot when the connection is blocked.",
    "결과 표 위의": "Above the results table,",
    "판정 분포 요약 바": "the distribution bar",
    "는 공개·부분공개·비공개와 보존기간(영구~3년) 분포를 100% 누적 막대와 건수·비율로 한눈에 보여 주며, 막대 조각이나 범례를 누르면 그 조건의 기록물만 표에 남습니다. 판정 결과는 표와 CSV 외에":
      "shows the disclosure and retention distribution as a 100% stacked bar with counts and shares; press a segment or a legend entry to keep only that condition in the table. Besides the table and CSV, results export as",
    "로 바로 내려받을 수 있습니다 — 종합 검토 보고서는 BRM Top 3 분류 결과·개인정보 탐지 현황·공개여부 판정·4대 HITL 게이트 검토 상태를 분포 요약과 함께 한 문서에 모은 A4 서식이고, 체크리스트는 4대 게이트·개인정보 비식별 검증 통과 여부와 이관 판정을 더합니다. 세 문서 모두 브라우저 안에서만 생성되어 외부로 전송되지 않습니다. 여기에 처리과 기록물관리 담당자가 교체될 때 쓰는":
      " — the comprehensive review report collects the BRM Top 3, personal-data findings, disclosure decisions and the state of the four HITL gates with the distribution summary on one A4 form, and the checklist adds gate and masking checks plus the transfer decision. All three are built inside the browser and never sent anywhere. A handover manual covers the case where a records officer leaves:",
    "이 더해집니다 — 인계 목록·미확정 G1~G4 대기 건·법정 기한·결재란을 A4 한 건에 모읍니다.":
      "brings the handover list, undecided G1–G4 items, statutory deadlines and the approval block together on one A4 page.",
    "결과 표 아래의": "Below the results table,",
    "보존기간·이관 예정 일정표": "the retention and transfer schedule",
    "는 생산연도와 보존기간(영구·준영구·30년·10년·5년·3년·1년)으로": "computes, from production year and retention period (permanent, semi-permanent, 30, 10, 5, 3 and 1 years), the due date of each",
    "기록관 이관 · 영구기록물관리기관 이관 · 평가·폐기": "transfer to the records centre, transfer to the permanent archive, and appraisal/disposal",
    "도래일을 계산해 건별로 보여 주고, 같은 일정을": "per record, and exports the same schedule as an",
    "일정 캘린더(.ics)": "calendar (.ics)",
    "로 한 번에 내려받아 Outlook · Google · Apple 캘린더에 그대로 넣을 수 있습니다 — RFC 5545 표준 UTF-8(CRLF) 파일을 브라우저 안에서 만들고, 일정마다":
      "file in one click for Outlook, Google or Apple Calendar — an RFC 5545 UTF-8 (CRLF) file built in the browser, with",
    "7일 전·1일 전 알림": "7-day and 1-day alerts",
    "을 넣으며 외부 전송은 0건입니다. 이 판정 결과와 G1~G4 확정 상태를 그대로 옮긴":
      "on every event and zero external transfers. The same decisions and G1–G4 states are carried into the",
    "처리과 기록물관리 담당자 인수인계 매뉴얼(.doc)": "records officer handover manual (.doc)",
    "도 같은 자리에서 내려받을 수 있습니다.": "downloadable from the same place.",
    "그 위의": "Above that,",
    "비공개 사유 × 보존기간 교차 요약": "the exemption × retention cross-tab",
    "은 정보공개법 제9조 제1항의 8개 비공개 사유와 보존기간을 교차해, 어느 사유로 몇 건이 몇 년 보존되는지를 한 표로 보여 줍니다. 사유를 확인하지 못한 비공개 건은 따로 모아 G3 재검토 대상으로 표시합니다. 이 공개 판정·교차표·처분 일정·HITL 상태를 한 문서에 모은":
      "cross-tabulates the eight exemption grounds of Article 9(1) of the Official Information Disclosure Act against retention periods, showing how many records are withheld on which ground and for how long. Closed records whose ground could not be confirmed are grouped separately for G3 re-review. The disclosure decisions, cross-tab, disposition schedule and HITL state come together in the",
    "공개·이관 통합 브리핑(.doc)": "disclosure and transfer briefing (.doc)",
    "은 기록관장·기관 보고용 A4 서식으로 바로 내려받을 수 있습니다.": "an A4 form for the head of the records centre or the institution.",
    "POST /classify · /pii/detect · /redaction/review": "POST /classify · /pii/detect · /redaction/review",
    "병렬 호출": "parallel calls",
    "라이브 API 연결됨": "Live API connected",
    "오프라인 · 내장 실측 스냅숏 사용 가능": "Offline · built-in measured snapshot available",
    "오프라인 · 내장 실측 스냅숏으로 폴백": "Offline · falling back to the built-in measured snapshot",
    "API 연결 확인 중…": "Checking API connection…",
    "라이브 API 병렬 호출 중…": "Calling the live API in parallel…",
    "5건 일괄 실행": "Run all 5",
    "초기화": "Reset",
    "5 / 5건 선택": "5 / 5 selected",
    "문서 카드를 눌러 선택·해제합니다.": "Press a document card to select or clear it.",
    "직접 문장 입력으로 문서 추가": "Add a document from your own text",
    "제목": "Title",
    "생산기관": "Agency",
    "생산연도": "Year",
    "본문": "Text",
    "예: 민원 처리 결과 보고": "e.g. Civil complaint handling report",
    "예: 행정안전부": "e.g. Ministry of the Interior and Safety",
    "공문서 본문을 붙여넣으세요. 개인정보가 포함되어 있으면 탐지·마스킹됩니다.": "Paste the text of the official document. Personal data is detected and masked.",
    "목록에 추가": "Add to list",
    "최대 2,000자 · 추가한 문서도 같은 API로 처리됩니다.": "Up to 2,000 characters · added documents go through the same API.",
    "BRM 분류 · PII 탐지 · 공개 판정": "BRM classification · PII detection · disclosure decision",
    "DISTRIBUTION": "DISTRIBUTION",
    "판정 분포 요약": "Distribution summary",
    "막대 조각이나 범례를 누르면 그 조건의 기록물만 표에 남습니다 · 다시 누르면 해제": "Press a segment or legend entry to keep only that condition · press again to clear",
    "공개여부": "Disclosure",
    "AI 판정 초안": "AI draft",
    "보존기간": "Retention",
    "G4 제안값": "G4 proposal",
    "공개여부 100% 누적 막대": "Disclosure 100% stacked bar",
    "보존기간 100% 누적 막대": "Retention 100% stacked bar",
    "공개여부 분포 건수와 비율": "Disclosure counts and shares",
    "보존기간 분포 건수와 비율": "Retention counts and shares",
    "필터 해제 ×": "Clear filter ×",
    "처리 문서": "Documents",
    "개인정보 탐지": "Personal data",
    "분류 신뢰도<0.85": "Confidence <0.85",
    "다건 일괄 처리 결과": "Batch results",
    "문서": "Document",
    "처리": "Source",
    "공개 판정": "Disclosure",
    "검토": "Actions",
    "근거 · 마스킹 보기 ▾": "Evidence · masked text ▾",
    "근거 · 마스킹 접기 ▴": "Hide evidence ▴",
    "근거 보기 · 2건": "Evidence · 2 items",
    "마스킹 결과 · 중복 유형 1건 정리": "Masked text · 1 duplicate type merged",
    "마스킹 결과": "Masked text",
    "판정 근거": "Decision rationale",
    "BRM CLASSIFICATION EVIDENCE": "BRM CLASSIFICATION EVIDENCE",
    "분류 근거 · 신뢰도 상세 분석": "Classification evidence · confidence detail",
    "+ BRM 단위과제 추천 Top 3": "+ BRM Top 3 unit tasks",
    "분류 근거 · 신뢰도 상세": "Classification evidence · confidence",
    "분류 근거를 볼 기록물 선택": "Choose a record to see its classification evidence",
    "BRM 단위과제": "BRM unit task",
    "순위": "Rank",
    "수준": "Level",
    "신뢰도": "Confidence",
    "근거 키워드": "Evidence keywords",
    "보존기간(G4 제안)": "Retention (G4)",
    "후보 비교 — 확정 전에 확인할 차이": "Candidate comparison — differences to confirm",
    "매칭 점수": "Match score",
    "1순위 대비": "vs. rank 1",
    "키워드 가중치": "Keyword weight",
    "상위 3후보의 보존기간 제안이 모두 영구로 같습니다.": "All three top candidates propose the same permanent retention.",
    "1·2순위 신뢰도 차이가 0.046으로 작습니다 — 근거 키워드가 겹쳐 오분류 가능성이 있으니 G1에서 경로를 직접 확인하세요.":
      "The confidence gap between rank 1 and 2 is only 0.046 — overlapping evidence keywords raise the risk of misclassification, so check the path at G1.",
    "키워드 가중치 = 제목 등장(최대 2회) × 3 + 본문 등장(최대 3회) × 1 · 보존기간은 단위과제 유형으로 추정한": "Keyword weight = 3 × title hits (max 2) + 1 × body hits (max 3) · retention is inferred from the unit-task type",
    "이며 확정은 기록물관리 전문가가 합니다(공공기록물법 시행령 제26조·별표 1).": ", confirmed by the records manager (Enforcement Decree art. 26 and Schedule 1).",
    "DISCLOSURE × RETENTION": "DISCLOSURE × RETENTION",
    "비공개 사유 × 보존기간 교차 요약": "Exemption ground × retention",
    "정보공개법 제9조 제1항의": "Cross-tabulates the",
    "8개 비공개 사유": "eight exemption grounds",
    "와 보존기간을 교차한 표입니다. 사유나 칸을 누르면 해당 기록물과 근거가 아래에 펼쳐집니다. 사유 후보는 AI 초안이며, 최종 특정은 G3 공개 심사에서 사람이 확정합니다.":
      "of Article 9(1) of the Official Information Disclosure Act against retention periods. Press a ground or a cell to expand the records and evidence below. Grounds are AI drafts; the final determination is made by a person at the G3 review.",
    "제9조 제1항 8개 사유": "Article 9(1) — eight grounds",
    "— ① 법령상 비밀·비공개 ② 국가안전보장·국방·통일·외교 ③ 국민 생명·신체·재산 보호 ④ 재판·수사·형 집행 ⑤ 감사·규제·입찰계약·의사결정 ⑥ 개인에 관한 사항 ⑦ 경영·영업상 비밀 ⑧ 부동산 투기·매점매석":
      "— ① secrecy under law ② national security, defence, reunification, diplomacy ③ protection of life, body or property ④ trials, investigation, sentencing ⑤ audit, regulation, tendering, decision-making ⑥ personal information ⑦ trade or business secrets ⑧ real-estate speculation and hoarding",
    "비공개·부분공개로 판정된 기록물만 집계합니다.": "Only records decided closed or partially open are counted.",
    "는 개인정보 탐지 결과로, 나머지 사유는 제목·본문·판정 근거의 근거 어휘로 후보를 표시하며, 한 기록물이 여러 사유에 해당하면 중복으로 셉니다.":
      "comes from personal-data detection; other grounds are flagged from vocabulary in the title, text and decision rationale, and a record matching several grounds is counted more than once.",
    "G3에서": "Records confirmed open at G3",
    "로 확정한 기록물은 사유 집계에서 빠지고, 비공개인데 사유를 확인하지 못한 건은": "drop out of the count, and closed records with no confirmed ground are listed separately as",
    "사유 미확인": "ground unconfirmed",
    "으로 따로 모아 G3 재검토 대상으로 표시합니다 — 30년 공개 원칙(공공기록물법 제35조) 미도달만으로 비공개인 경우와 구분합니다.":
      "for G3 re-review — distinct from records kept closed only because the 30-year rule (Public Records Act art. 35) has not yet been met.",
    "보존기간은 G4 확정값이 있으면 확정값, 없으면 AI 제안값으로 교차합니다. 분포 요약에서 필터를 걸면 이 표와 통합 브리핑도 지금 보이는 기록물만 담습니다.":
      "Retention uses the value confirmed at G4, or the AI proposal when none is confirmed. A filter on the distribution bar narrows this table and the briefing to the visible records.",
    "국방·수사·입찰 등 다른 사유는 위": "For other grounds such as defence, investigation or tendering, use",
    "에 해당 내용을 넣고 일괄 실행하면 교차표에 바로 반영됩니다.": "above with that content and run the batch; the cross-tab updates immediately.",
    "비공개 사유": "Exemption ground",
    "이 사유에 해당하는 기록물 없음": "No records on this ground",
    "DISPOSITION SCHEDULE": "DISPOSITION SCHEDULE",
    "보존기간·이관 예정 일정표": "Retention and transfer schedule",
    "생산연도·보존기간으로": "From the production year and retention period it computes the due dates for",
    "도래일을 계산합니다. 표의 일정은": ". The schedule exports as a",
    "로 한 번에 내려받아 Outlook · Google 캘린더 · Apple 캘린더에 그대로 넣을 수 있습니다 — 일정마다 7일 전·1일 전 알림이 붙습니다.":
      "file for Outlook, Google Calendar or Apple Calendar, with a 7-day and a 1-day alert on every event.",
    "기산일": "Start date",
    "= 단위과제 기록물의 처리가 완결된 날이 속하는 다음 연도의 1월 1일 (시행령 제26조⑤)":
      "= 1 January of the year after the year in which processing of the unit-task records was completed (Enf. Decree art. 26⑤)",
    "= 기산일부터 2년 범위 내(생산연도+2년 12월 31일) — 업무관리시스템으로 생산·접수된 전자기록물은 매 1년 단위로 전년도 기록물을 이관 (시행령 제32조①) · 2027년 1월 1일 시행 개정으로 기산일부터 1년으로 단축됩니다":
      "= within 2 years of the start date (31 December of production year + 2) — electronic records created or received in the records system are transferred annually (Enf. Decree art. 32①); from 1 January 2027 the window shortens to 1 year",
    "= 보존기간 30년 이상(영구·준영구 포함)은 기산일부터 5년이 경과한 다음 연도 중 이관 (시행령 제40조① · 2026년 8월 25일 개정으로 종전 10년 → 5년). 개정 시행 당시 이미 5년이 경과한 기록물은 종전 10년 규정을 따릅니다(부칙 제17조)":
      "= records kept 30 years or longer (including permanent and semi-permanent) move in the year after 5 years from the start date (Enf. Decree art. 40①, shortened from 10 to 5 years on 25 Aug 2026); records already past 5 years at that date follow the former 10-year rule (Addenda art. 17)",
    "= 보존기간 30년 이하는 만료 시, 준영구·영구는 기산일부터 70년(동종·대량 50년) 경과 후 보존가치 평가로 영구 재책정·보류·폐기(보류는 5년마다 재평가) (시행령 제53조①②)":
      "= records kept 30 years or less are appraised at expiry; semi-permanent and permanent records are appraised after 70 years (50 for bulk series) and then re-designated, held or disposed of (held records are re-appraised every 5 years) (Enf. Decree art. 53①②)",
    "보존기간은 G4 확정값이 있으면 확정값으로, 없으면 AI 제안값으로 계산합니다. 실제 이관 시기는 관할 영구기록물관리기관이 제시하는 일정과 기록관리기준표가 우선합니다.":
      "Retention uses the value confirmed at G4, or the AI proposal when none is confirmed. The schedule given by the permanent archive and the records management standard table take precedence in practice.",
    "⤓ CSV 내려받기 (UTF-8 BOM)": "⤓ Download CSV (UTF-8 BOM)",
    "종합 검토 보고서(.doc) 내보내기": "Comprehensive review report (.doc)",
    "공문서 보고서(.doc) 내보내기": "Official report (.doc)",
    "이관 사전 점검 체크리스트(.doc)": "Pre-transfer checklist (.doc)",
    "일정 캘린더 (.ics) 내려받기": "Calendar (.ics)",
    "공개·이관 통합 브리핑(.doc) 내보내기": "Disclosure and transfer briefing (.doc)",
    "인수인계 매뉴얼(.doc) 내려받기": "Handover manual (.doc)",
    "심의 회의록(.doc) 내려받기": "Review minutes (.doc)",
    "이관·심의 통합 패키지(.zip) 내려받기": "Download package (.zip)",
    "HITL 감사로그(.csv)": "HITL audit log (.csv)",
    "HITL 감사로그(.json)": "HITL audit log (.json)",
    "HITL 감사로그(.csv / .json)": "HITL audit log (.csv / .json)",
    "결과는": "Results combine the responses of",
    "(BRM 17,634노드 사전),": "(the 17,634-node BRM dictionary),",
    "(개인정보 6종),": "(six personal-data types),",
    "(공개 적합성·법적 근거)의 응답을 문서별로 합친 것입니다. 같은 문자열이 여러 유형 패턴에 걸린 경우(예: 휴대전화가 계좌번호 패턴에도 매칭) 대표 유형 1건으로 정리했고, 공개 판정 근거의 건수도 같은 기준으로 맞췄습니다. API에 연결할 수 없을 때는":
      "(disclosure suitability and legal basis) per document. Where one string matched several patterns (a mobile number also matching an account pattern) it counts once, and the counts in the rationale follow the same rule. When the API cannot be reached, the page uses",
    "에 같은 API로 측정해 둔 스냅숏을 쓰고, 스냅숏이 없는 직접 입력 문서는 로컬 규칙 휴리스틱으로 처리합니다 — 표의 처리 열에": "a snapshot measured from the same API, and documents you added that are not in it are handled by local rules — the Source column marks",
    "으로 표시됩니다.": "for each row.",
    "LIVE / 스냅숏 / 휴리스틱": "LIVE / Snapshot / Heuristic",

    /* ── 04 HITL ── */
    "4대 HITL 승인 게이트 인터랙티브 체험": "Four HITL approval gates, hands on",
    "11단계 파이프라인에서 사람이 멈추는 네 지점입니다. AI의 제안을 확인하고 승인하거나 보완 사유를 남겨 보세요. 결정은 문서별 감사 추적으로 쌓입니다.":
      "These are the four points where a person stops an 11-stage pipeline. Check the AI proposal, approve it or leave a reason for revision; decisions accumulate in a per-document audit trail.",
    "대상 문서": "Target document",
    "이 문서 초기화": "Reset this document",
    "분류 확정": "Classification",
    "개인정보 비식별 승인": "Personal-data redaction",
    "공개여부 확정": "Disclosure decision",
    "보존기간 확정": "Retention decision",
    "감사 추적": "Audit trail",
    "AUDIT TRAIL · 이 문서": "AUDIT TRAIL · this document",
    "아직 결정이 없습니다. 게이트에서 승인 또는 보완 요청을 누르면 시각·게이트·사유가 이 로그에 남습니다.":
      "No decisions yet. Approve or request revision at a gate and the time, gate and reason are recorded here.",
    "4개 게이트 통과 — 공개 목록 이관 단계로 진행할 수 있습니다.": "All four gates passed — the record can move to the public-list transfer stage.",
    "실제 시스템에서는 이 시점에 승인자 서명과 감사 기록이 생성되고, 이관·공개 목록 반영 요청이 RAMP로 전송됩니다. AI는 제안하고, 결정과 책임은 사람에게 남습니다.":
      "In the live system this is where the approver's signature and audit record are created and the transfer and public-list request is sent to RAMP. The AI proposes; the decision and the responsibility stay with a person.",
    "결정 사유 (보완 요청 시 필수)": "Reason (required when requesting revision)",
    "예: 상위 후보 2번이 문서 맥락에 더 맞습니다.": "e.g. Candidate 2 fits the document context better.",
    "다음 게이트 →": "Next gate →",
    "승인": "Approve",
    "보완 요청": "Request revision",
    "대기": "Pending",
    "미검토": "Not reviewed",
    "확인 필요": "Needs review",
    "탐지 없음": "None detected",
    "이관 가능": "Ready to transfer",
    "보완 후 이관": "Transfer after revision",
    "통과": "Passed",
    "보완 필요": "Revision needed",
    "분류 후보 선택": "Choose a classification candidate",
    "근거 3개 키워드": "3 evidence keywords",
    "AI 추천 공개": "AI: open",
    "AI 제안 영구": "AI: permanent",
    "상위 후보와 근거 키워드가 문서 실제 맥락과 맞는지 확인합니다.": "Check that the top candidate and its evidence keywords match the document's actual context.",
    "기관 이관 이력·유사 기록물 분류와 충돌하지 않는지 봅니다.": "Check for conflict with the agency's transfer history or similar records.",
    "확정하면 분류 이력이 감사 추적으로 남고, 단위과제·보존기간은 기록관리기준표(시행령 제25조)에 반영됩니다.":
      "Once confirmed, the classification is kept in the audit trail and the unit task and retention are reflected in the records management standard table (Enf. Decree art. 25).",
    "승인·보완 요청은 브라우저 안에서만 시뮬레이션되며 서버에 저장되지 않습니다. 실제 운영에서는 HITL 결정이 감사 추적과 함께 남고, 단위과제·보존기간은 기록관리기준표(시행령 제25조)에 반영되고, 공개 여부 재분류(법 제35조)로 이어집니다. 여기서 기록한 결정은 문서별로 쌓여":
      "Approvals and revision requests are simulated in the browser only and are not stored on a server. In production each decision is kept with an audit trail, reflected in the records management standard table (Enf. Decree art. 25) and carried into the disclosure reclassification (Act art. 35). Decisions made here accumulate per document and export as",
    "03 섹션의 HITL 감사로그(.csv / .json)": "the HITL audit log (.csv / .json) in section 03",
    "로 내려받을 수 있습니다 — 결정 시각(KST·ISO 8601)·게이트·관련 법령·사유·재작업 회차까지 담습니다.":
      "with the decision time (KST, ISO 8601), gate, governing law, reason and revision round.",
    "상위 후보가 더 적합": "Top candidate is a better fit",
    "근거 키워드 약함": "Weak evidence keywords",
    "기관 이관 이력 반영 필요": "Agency transfer history needed",
    "유사 기록물과 불일치": "Conflicts with similar records",
    "BRM 사전 매칭 1,963건 중 상위 4건을 표시합니다. 다른 후보를 지정하면 그 경로로 확정됩니다.":
      "Showing the top 4 of 1,963 BRM dictionary matches. Choosing another candidate confirms that path instead.",
    "BRM 분류 에이전트 · STEP 05 · 분류 · 대상: 국무회의 회의록 철 (1988)": "BRM classification agent · STEP 05 · classify · target: Cabinet meeting minutes file (1988)",

    /* ── 05 아키텍처 ── */
    "네 개의 층, 하나의 흐름": "Four layers, one flow",
    "수집된 기록이 판독·지능화·연결을 거쳐 서비스로 나갑니다. 각 층을 눌러 구성 요소와 저장소 경로를 확인하세요.":
      "Collected records pass through reading, intelligence and linking on their way to services. Press a layer to see its components and source paths.",
    "수집 · 디지털화": "Ingest · digitise",
    "지능화": "Intelligence",
    "검색 · 연결": "Retrieve · link",
    "서비스 · 거버넌스": "Serve · govern",
    "RAMP 연동, 레이아웃 분석, 3모델 OCR, 후처리": "RAMP integration, layout analysis, 3-model OCR, post-processing",
    "BRM 분류, 메타데이터·개체명, 비밀해제 심사, 품질": "BRM classification, metadata and entities, declassification review, quality",
    "임베딩·벡터 인덱스, 하이브리드 랭킹, RiC-CM 그래프": "Embeddings and vector index, hybrid ranking, RiC-CM graph",
    "FastAPI, 에이전트 오케스트레이터, MCP, 감사·보안": "FastAPI, agent orchestrator, MCP, audit and security",
    "수집": "Ingest",
    "판독·정규화": "Read · normalise",
    "분류·기술": "Classify · describe",
    "색인·그래프": "Index · graph",
    "검색·심사·공개": "Search · review · open",
    "아키텍처 계층": "Architecture layers",
    "데이터 흐름": "Data flow",
    "기록물통합서비스플랫폼(RAMP)과 파일 시스템에서 원본을 수집하고, 파일 무결성·형식을 먼저 검사합니다.":
      "Collects originals from the Records Integration Service Platform (RAMP) and file systems, checking file integrity and format first.",
    "YOLO 기반 문서 레이아웃 분석으로 표·도장·필사 영역을 나눈 뒤 영역별로 OCR을 겁니다.":
      "YOLO-based layout analysis separates tables, seals and handwriting, then runs OCR region by region.",
    "Qwen3-VL · PaddleOCR · TrOCR 앙상블이 서로의 결과를 검증하고 신뢰도가 낮은 구간을 표시합니다.":
      "The Qwen3-VL, PaddleOCR and TrOCR ensemble cross-checks its own output and flags low-confidence passages.",
    "도메인 사전·한자 병기·날짜 정규화 후처리로 판독문을 기록물 기술에 쓸 수 있는 형태로 만듭니다.":
      "Domain dictionaries, Sino-Korean glossing and date normalisation turn the transcript into text fit for archival description.",

    /* ── 06 파이프라인 ── */
    "11단계, 사람이 멈추는 네 지점": "Eleven stages, four places where a person steps in",
    "자동화는 앞으로 나아가되, 권한이 필요한 결정은 사람에게 돌아옵니다. 노란 단계는 HITL 게이트가 걸린 지점입니다.":
      "Automation moves forward, but decisions that need authority come back to a person. Amber stages are the HITL gates.",
    "수집 (Ingest)": "Ingest",
    "레이아웃 (Layout)": "Layout",
    "후처리 (Post)": "Post-processing",
    "분류 (Classify)": "Classify",
    "메타데이터 (Metadata)": "Metadata",
    "비밀해제 (Redaction)": "Declassification",
    "임베딩 (Embedding)": "Embedding",
    "그래프 (Graph)": "Graph",
    "보안 (Security)": "Security",
    "품질 (Quality)": "Quality",
    "RAMP/파일시스템에서 기록물 수집": "Collect records from RAMP and file systems",
    "YOLO-DocLayout 문서 영역 분석": "YOLO-DocLayout region analysis",
    "3모델 앙상블 (Qwen3-VL + PaddleOCR + TrOCR)": "3-model ensemble (Qwen3-VL + PaddleOCR + TrOCR)",
    "맞춤법 교정, 한자 병기, 구조화": "Spelling fixes, Sino-Korean glossing, structuring",
    "BRM 업무기능 자동 매핑 (F1>=0.92)": "Automatic BRM functional mapping (F1 ≥ 0.92)",
    "제목/요약/키워드/NER 자동 생성": "Automatic title, summary, keywords and NER",
    "PII 탐지 + 공개 적합성 [HITL 필수]": "PII detection + disclosure suitability [HITL required]",
    "BGE-M3-Korean 1024차원 벡터화": "BGE-M3-Korean 1024-dim vectors",
    "RiC-CM 1.0 지식그래프 노드/관계": "RiC-CM 1.0 knowledge-graph nodes and relations",
    "4중 보안 스캐닝 (ISMS-P)": "Four-layer security scanning (ISMS-P)",
    "6항목 품질 검증 게이트": "Six-check quality gate",
    "STEP 07 · HITL": "STEP 07 · HITL",
    "비공개→공개 전환 최종 결정": "Final decision on opening closed records",
    "AI 분류에 대한 이의 처리": "Handling challenges to AI classification",
    "보존기간 연장/단축 승인": "Approving retention changes",
    "기록물 폐기 2인 이상 승인": "Disposal approval by two or more officers",

    /* ── 07 MCP ── */
    "다섯 개 서버, 마흔일곱 개 도구": "Five servers, forty-seven tools",
    "기록관리 에이전트, 지식그래프, 국제 아카이브, 기록물 법령, RAMP 연동. AI가 기록 업무를 호출하는 표준 인터페이스입니다.":
      "Records agent, knowledge graph, international archives, records law and RAMP integration — the standard interface through which AI calls records work.",
    "서버별": "Press any",
    ".mcp.json": ".mcp.json",
    "항목이나 CLI 명령을 눌러 그대로 복사하세요.": "entry or CLI command to copy it as is.",
    "전체 .mcp.json 복사": "Copy all .mcp.json",
    "CLI 5줄 복사": "Copy 5 CLI lines",
    "서버": "Server",
    "역할": "Role",
    "도구": "Tools",
    "수": "No.",
    "설정": "Config",
    "복사한 항목은": "Paste the copied entry into",
    "의": "'s",
    "에 그대로 붙이면 Claude Code·Desktop이 인식합니다. 경로는 저장소 루트 기준이므로": "and Claude Code or Desktop will pick it up. Paths are relative to the repository root, so run it from your clone after",
    "한 폴더에서": "in that folder.",
    "후 실행하세요.": "",
    "기록관리 42개 에이전트 (ARAM-ADK 래핑)": "42 records agents (wrapping ARAM-ADK)",
    "RiC-CM 속성 그래프 + 질의 엔진": "RiC-CM property graph + query engine",
    "NARA·TNA·DPLA 통합 검색 + RG 발굴 + Vision OCR": "NARA, TNA and DPLA search + record-group discovery + Vision OCR",
    "공공기록물법 해석 + 보존기간 산정 + 법적 근거": "Records Act interpretation + retention calculation + legal basis",
    "기록물통합서비스플랫폼(RAMP) 연동": "Records Integration Service Platform (RAMP) integration",
    "MCP 서버별 역할·도구·설정 복사": "Role, tools and config copy for each MCP server",

    /* ── 08 품질 ── */
    "성능 목표와 법적 기준": "Performance targets and legal baselines",
    "좋은 모델보다 통과해야 하는 기준이 먼저입니다. 목표치는 파이프라인 품질 게이트의 판정 기준으로 쓰입니다.":
      "The criteria a system must pass come before the model. These targets are the pass thresholds of the pipeline's quality gates.",
    "품질 게이트 목표": "Quality gate targets",
    "적용 법령·기준": "Governing laws and standards",
    "성능": "Performance",
    "준수": "Compliance",
    "적용중": "In force",
    "자연어 검색 Recall@10": "Natural-language search Recall@10",
    "BRM 분류 F1": "BRM classification F1",
    "메타데이터 ROUGE-1": "Metadata ROUGE-1",
    "OCR 정확도 하한 — 인쇄": "OCR accuracy floor — print",
    "OCR 정확도 하한 — 필사": "OCR accuracy floor — handwriting",
    "OCR 정확도 하한 — 훼손": "OCR accuracy floor — damaged",
    "비밀해제 PII Precision": "Declassification PII precision",

    /* ── 09 시작하기 ── */
    "내 환경에서 돌려보기": "Run it in your own environment",
    "GPU가 없어도 CPU 모드로 검색·분류·개인정보 탐지를 그대로 실행할 수 있습니다.":
      "Search, classification and personal-data detection also run in CPU mode without a GPU.",
    "복사": "Copy",
    "복사됨": "Copied",
    "전체 문서는 저장소의": "Full documentation lives in",
    "(제품 요구사항)와": "(product requirements) and",
    "(기술 설계)에서 볼 수 있습니다. 배포는": "(technical design). Deployment follows",
    "를 따릅니다.": ".",

    /* ── 푸터 ── */
    "AI 기반 국가기록물 지능형 검색·분류·활용 체계. 기록관리 업무의 판단을 대신하지 않고, 판단에 필요한 근거를 더 빠르게 만듭니다.":
      "An AI system for intelligent search, classification and use of national records. It does not replace the records manager's judgement; it makes the evidence for that judgement faster to reach.",
    "체험": "Try",
    "문서": "Docs",
    "저장소": "Repository",
    "고지 · 출처": "Notice · sources",
    "라이브 앱 (Vercel)": "Live app (Vercel)",
    "브라우저 데모": "Browser demo",
    "API 문서 (Swagger)": "API docs (Swagger)",
    "제품 요구사항 (PRD)": "Product requirements (PRD)",
    "기술 설계 (TDD)": "Technical design (TDD)",
    "배포 가이드": "Deployment guide",
    "데이터 출처: 국가기록원 공공데이터포털의 기능별분류체계(BRM)·기록물 메타데이터, 국무회의 회의록 등 공개 기록물. 샘플 문서는 학습·시연용입니다.":
      "Sources: the BRM functional classification and records metadata from the National Archives of Korea open-data portal, and public records such as cabinet meeting minutes. Sample documents are for training and demonstration.",
    "v1.0.1 · 최종 갱신 2026-12-06": "v1.0.1 · last updated 2026-12-06",
    "v1.1.0 · 최종 갱신 2026-12-11": "v1.1.0 · last updated 2026-12-11",
    "v1.1.0 · 최종 갱신 2026-12-12": "v1.1.0 · last updated 2026-12-12",
    "기록관리 제품군 · 구조 도판": "Records suite · architecture plates",
    "기록관리 MCP 3종 · 구조": "Records MCP ×3 · architecture",
    "구조 도판 3장": "3 architecture plates",
    "플러그인 마켓": "Plugin marketplace",
    "© 2026 NARA-AI Project · 공공기록물 관리 체계 연구·프로토타입": "© 2026 NARA-AI Project · public-records management research prototype",
    "기록관리 판단은 기록물관리 전문가의 검토로 확정됩니다 · 데모 데이터는 실제 기록물 원문이 아닙니다.":
      "Records decisions are settled by review of a records management professional · demo data is not the text of real records.",

    "기록물 이관 사전 점검 체크리스트(.doc)": "Pre-transfer checklist (.doc)",
    "종합 검토 보고서(.doc)": "Comprehensive review report (.doc)",
    "공문서 보고서(.doc)": "Official report (.doc)",
    "일정 캘린더 (.ics)": "Calendar (.ics)",
    "일정 캘린더(.ics)": "Calendar (.ics)",
    "인수인계 매뉴얼(.doc)": "Handover manual (.doc)",
    "심의 회의록(.doc)": "Review minutes (.doc)",
    "Precision ≥ 0.95 · HITL 필수 · 법적 근거 인용": "Precision ≥ 0.95 · HITL required · cites the legal basis",
    "CER ≤ 3% (인쇄) / 7% (필사) / 10% (훼손)": "CER ≤ 3% (print) / 7% (handwriting) / 10% (damaged)",
    "ROUGE-1 ≥ 0.85 · 기관·인물·지역·날짜 개체": "ROUGE-1 ≥ 0.85 · agency, person, place and date entities",
    "F1 ≥ 0.92 · 5단계 계층 · 근거 키워드 표시": "F1 ≥ 0.92 · five-level hierarchy · evidence keywords shown",
    "AI 기본법 · ISMS-P · N2SF · 공공기록물법": "AI Framework Act · ISMS-P · N2SF · Public Records Act",
    "JWT+RBAC · PII 6종 · 4중 스캔 · TLS 1.3": "JWT+RBAC · six PII types · four-layer scan · TLS 1.3",
    "비밀해제HITL · 폐기2인승인 · 30년공개 · 감사10년": "Declassification HITL · two-person disposal · 30-year opening · 10-year audit",
    "HITL 4개 · 감사추적 · 설명가능성 · 편향방지": "Four HITL gates · audit trail · explainability · bias control",
    "에어갭 · 망분리 · 데이터주권 · CSAP": "Air-gap · network separation · data sovereignty · CSAP",
    "특별한 공개 제한 사유 없음": "No specific ground for restricting disclosure",
    "제9조 사유 확인": "Art. 9 ground check",
    "영구기록물관리기관": "Permanent archive",
    "G1. 분류 확정": "G1. Classification",
    "비밀해제 심사": "Declassification review",
    "보존기간 변경": "Retention change",
    "분류 이의": "Classification challenge",
    "폐기 승인": "Disposal approval",
    "BRM 대 › 중 › 소기능": "BRM large › medium › unit task",
    "공공기록물 보존 포맷": "Preservation formats for public records",
    "재난 대응": "Disaster response",
    "회의록": "Meeting minutes",
    "UTF-8 BOM 확인": "UTF-8 BOM ok",
    "깨진 문자 0건": "0 broken characters",
    "UTF-8 검증 통과": "UTF-8 verified",
    "UTF-8 검증 실패": "UTF-8 check failed",
    "UTF-8 BOM 없음": "no UTF-8 BOM",
    "알림 7일·1일 전": "7-day and 1-day alerts",
    "외부 전송 0건": "0 bytes sent",
    "원문 PII": "source PII",
    "# 1. 환경 설정": "# 1. Environment setup",
    "# 2. 데모 데이터 색인 (30건)": "# 2. Index the demo data (30 records)",
    "# 3. 서버 시작 — GPU 또는 CPU": "# 3. Start the server — GPU or CPU",
    "# 4. 접속": "# 4. Open",
    "# 웹 UI": "# web UI",
    ":: 1. 초기 설정": ":: 1. Initial setup",
    ":: 2. 데모 데이터 (30건)": ":: 2. Demo data (30 records)",
    ":: 3. 서버 시작": ":: 3. Start the server",
    ":: 4. 환경 점검 · 테스트": ":: 4. Environment check · test",

    "결과 표 생성": "results table built",
    "지남": "overdue",
    "STEP 05 · 분류": "STEP 05 · classify",
    "STEP 07 · 비밀해제": "STEP 07 · declassify",
    "STEP 07 · 공개 심사": "STEP 07 · disclosure review",
    "STEP 10 · 보존": "STEP 10 · retention",
    "이 BRM 경로로 분류를 확정할까요?": "Confirm this BRM path as the classification?",
    "탐지된 개인정보를 이 범위로 비식별 처리할까요?": "Redact the detected personal data to this extent?",
    "AI 추천과 같은 공개 판정으로 확정할까요?": "Confirm the disclosure decision recommended by the AI?",
    "제안된 보존기간으로 확정할까요?": "Confirm the proposed retention period?",
    "탐지 유형과 마스킹 범위가 적절한지 확인합니다.": "Check that the detected types and masking scope are appropriate.",
    "정형 패턴에 걸리지 않는 성명·주소·직위 등 비정형 정보가 없는지 봅니다.": "Look for unstructured information — names, addresses, titles — that the patterns miss.",
    "가명처리·부분 마스킹으로 대체할지 결정합니다.": "Decide whether to pseudonymise or mask partially instead.",
    "생산 후 30년 경과 여부와 공개 원칙 적용을 확인합니다.": "Check whether 30 years have passed and the disclosure principle applies.",
    "제3자 정보·법령상 비공개 사유(제35조제3항 단서)가 있는지 봅니다.": "Check for third-party information and statutory exemptions (art. 35(3) proviso).",
    "부분공개 시 비공개로 남길 부분을 특정합니다.": "For partial opening, specify what stays closed.",
    "기록물 유형별 법정 보존기간과 업무 증빙 필요성을 확인합니다.": "Check the statutory retention for the record type and the evidential need.",
    "준영구·영구 대상 여부와 평가심의회 심의 대상을 봅니다.": "Check semi-permanent or permanent status and whether appraisal review applies.",
    "변경 시 사유와 근거를 함께 기록합니다.": "Record the reason and basis together with any change.",
    "과잉 마스킹": "Over-masking",
    "탐지 누락 의심": "Possible detection gap",
    "가명처리로 대체": "Replace with pseudonymisation",
    "마스킹 범위 조정": "Adjust masking scope",
    "제3자 정보 포함": "Contains third-party data",
    "법령상 비공개 사유": "Statutory exemption",
    "개인정보 보호 필요": "Personal data needs protection",
    "공개 범위 축소": "Narrow the disclosed scope",
    "업무 증빙 필요": "Evidential need",
    "법정 보존기간 미확인": "Statutory retention unconfirmed",
    "이력 관리 필요": "History management needed",
    "평가심의회 회부": "Refer to appraisal review",
    "BRM 분류 에이전트": "BRM classification agent",
    "비밀해제 심사 에이전트": "Declassification review agent",
    "공개 심사 에이전트": "Disclosure review agent",
    "보존기간 산정 에이전트": "Retention calculation agent",
    "BRM 분류 경로 확정 (시행령 제25조)": "Confirm the BRM path (Enf. Decree art. 25)",
    "비식별 범위 승인 (개인정보보호법 제21조)": "Approve the redaction scope (PIPA art. 21)",
    "공개여부·제9조 사유 확정 (법 제35조)": "Settle disclosure and the Art. 9 ground (Act art. 35)",
    "보존기간 확정 (시행령 제26조)": "Settle the retention period (Enf. Decree art. 26)",
    "게이트 검토 완료": "Gate reviewed",

    "문서 5건을 선택하고": "Select the five documents and press",
    "일괄 실행": "Run all five",
    "을 누르면, 문서별 BRM 분류 · 개인정보 탐지 · 공개 판정 초안이 이 표에 정리됩니다.": "to build this table — BRM classification, personal-data detection and a draft disclosure decision for each document.",
    "공공기록물법": "Public Records Act",
    "AI 기본법": "AI Framework Act",
    "ISMS-P": "ISMS-P",
    "N2SF": "N2SF",
    "공개 여부 재분류": "Disclosure reclassification",
    "보존기간 확정": "Retention decision",
    "분류·기록관리기준표 반영": "Reflect in the classification standard table",
    "폐기 심사·심의": "Disposal review",
    "사람의 검토와 승인이 필요한 결정 지점입니다.": "A decision point that needs human review and approval.",
    "비밀해제 HITL": "Declassification HITL",
    "폐기 2인승인": "Two-person disposal approval",
    "30년 공개": "30-year opening",
    "감사 10년": "10-year audit",

    "API 연결됨": "API connected",
    "연결 실패": "Connection failed",
    "API에 연결할 수 없습니다": "Cannot reach the API",
    "오프라인 샘플 모드": "Offline sample mode",
    "검색 실패": "Search failed",
    "분류 실패": "Classification failed",
    "탐지 실패": "Detection failed",
    "인덱싱 대기": "awaiting index",
    "검색 중…": "searching…",
    "분류 중…": "classifying…",
    "탐지 중…": "detecting…",
    "일치하는 기록을 찾지 못했습니다. 다른 낱말로 시도해 보세요.": "No matching records. Try another term.",

    "개인정보": "PII",
    "이관 판정": "Transfer",
    "연번": "No.",
    "기록물": "Record",
    "문서ID": "Doc ID",

    "실행 중…": "Running…",
    "검색": "Search",
    "검색 중…": "Searching…",
    "분류 중…": "Classifying…",
    "탐지 중…": "Detecting…",

    /* ── 상태 · 공통 ── */
    "공개": "Open",
    "부분공개": "Partial",
    "비공개": "Closed",
    "미판정": "Undecided",
    "영구": "Permanent",
    "준영구": "Semi-permanent",
    "30년": "30 yrs",
    "10년": "10 yrs",
    "5년": "5 yrs",
    "3년": "3 yrs",
    "1년": "1 yr",
    "합계": "Total",
    "대상": "Target",
    "기준": "Basis",
    "기록관 이관": "Transfer to records centre",
    "영구기록물관리기관 이관": "Transfer to permanent archive",
    "평가 · 폐기": "Appraisal · disposal",
    "평가·폐기": "Appraisal · disposal",
    "처분 일정": "Disposition events",
    "기한 지남": "Overdue",
    "90일 내": "Within 90 days",
    "1년 내": "Within 1 year",
    "다음 일정": "Next event",
    "대상 아님": "n/a",
    "소기능": "unit task",
    "중기능": "mid-level function",
    "대기능": "top-level function",
    "인계 목록": "Handover list",
    "법정 기한": "Statutory deadlines",
    "미확정 G1~G4 대기 건": "Undecided G1–G4 items",
    "인계·인수 확인과 결재란": "Handover confirmation and approval",
    "(문서별 분류·비식별·공개·보존기간·이관 판정과 다음 법정 기한),": "(classification, redaction, disclosure, retention, transfer decision and next deadline per document),",
    "(기록관 이관·영구기록물관리기관 이관·보존가치 평가),": "(transfer to the records centre, transfer to the permanent archive, appraisal),",
    "을 A4 한 건에 모읍니다.": "on one A4 page.",
    "판정 분포 요약": "Distribution summary",
    "제1호": "①", "제2호": "②", "제3호": "③", "제4호": "④",
    "제5호": "⑤", "제6호": "⑥", "제7호": "⑦", "제8호": "⑧",
    "법령상 비밀·비공개": "Secrecy under law",
    "국가안전보장·국방·통일·외교": "National security · defence · reunification · diplomacy",
    "국민 생명·신체·재산 보호": "Protection of life, body or property",
    "재판·수사·형 집행": "Trials · investigation · sentencing",
    "감사·규제·입찰계약·의사결정": "Audit · regulation · tendering · decision-making",
    "개인에 관한 사항": "Personal information",
    "경영·영업상 비밀": "Trade or business secrets",
    "부동산 투기·매점매석": "Real-estate speculation · hoarding",
    "다른 법률 또는 법률이 위임한 명령에 따라 비밀·비공개로 규정된 정보": "Information made secret or non-disclosable by another Act or by an order delegated under it",
    "국가안전보장·국방·통일·외교관계 등 국가의 중대한 이익을 현저히 해칠 우려": "Serious risk of harm to vital national interests such as security, defence, reunification or diplomacy",
    "국민의 생명·신체 및 재산의 보호에 현저한 지장을 초래할 우려": "Serious risk of harm to the life, body or property of citizens",
    "진행 중인 재판, 범죄 예방·수사·공소·형 집행·교정에 관한 사항": "Matters of pending trials, crime prevention, investigation, prosecution, sentencing or corrections",
    "감사·감독·검사·시험·규제·입찰계약·의사결정·내부검토 과정": "Audit, supervision, inspection, testing, regulation, tendering, decision-making or internal review",
    "성명·주민등록번호 등 개인에 관한 사항 — 사생활의 비밀·자유 침해 우려": "Personal matters such as names and resident registration numbers — risk to privacy and personal freedom",
    "법인·단체·개인의 경영상·영업상 비밀": "Trade or business secrets of a corporation, organisation or individual",
    "공개될 경우 부동산 투기·매점매석 등으로 특정인에게 이익·불이익을 줄 우려": "Risk of giving a particular person an advantage or disadvantage through real-estate speculation or hoarding",
    "주민등록번호 · 전화번호 · 계좌번호": "Resident ID · phone · account",
    "전화번호 · 이메일": "Phone · email",
    "주민등록번호": "Resident ID",
    "전화번호": "Phone",
    "이메일": "Email",
    "계좌번호": "Account",
    "PII 2건 탐지": "2 PII items detected",
    "PII 3건 탐지": "3 PII items detected",
    "탐지된 개인정보 없음": "No personal data detected",
    "비식별 처리 · 원문 114자": "Redacted · 114-char source",
    "비식별 처리 · 원문 144자": "Redacted · 144-char source",
    "국무조정실": "Office for Government Policy Coordination",
    "국가기록원": "National Archives of Korea",
    "국가보훈부": "Ministry of Patriots and Veterans Affairs",
    "행정안전부": "Ministry of the Interior and Safety",
    "소방청": "National Fire Agency",
    "국무회의 회의록 철 (1988)": "Cabinet meeting minutes file (1988)",
    "일제강점기 토지대장 디지털화 (1918)": "Digitised colonial-era land registers (1918)",
    "참전유공자 수당 지급 대장 (1995)": "Korean War veterans' benefit ledger (1995)",
    "개인정보 유출 사고 대응 결과 보고 (2025)": "Personal data breach response report (2025)",
    "재난 대응 매뉴얼 — 화재·지진 (2024)": "Disaster response manual — fire and earthquake (2024)",
    "「국무회의 회의록 철 (1988)」 · BRM 후보 1,963건 중 상위 3개 단위과제를 키워드 가중치·보존기간과 함께 비교합니다 · LIVE API 응답":
      "「Cabinet meeting minutes file (1988)」 · compares the top 3 unit tasks of 1,963 BRM candidates with keyword weights and retention · LIVE API response",
    "근거 키워드 가중 합이 가장 큰 후보는 1순위 「대통령국무총리지시사항관리」(3.0)입니다.": "The candidate with the largest keyword weight is rank 1, 「대통령국무총리지시사항관리」 (3.0).",
    "생산 후 31년 경과 → 30년 원칙적 공개 대상. PII 3건 탐지 → 가명처리 후 부분공개": "31 years since creation → open in principle after 30; 3 PII items detected → partial opening after pseudonymisation",
    "생산 후 38년 경과 → 30년 원칙적 공개 대상": "38 years since creation → open in principle after 30",
    "생산 후 108년 경과 → 30년 원칙적 공개 대상": "108 years since creation → open in principle after 30",
    "공공기록물법 제35조 (30년 경과 기록물 공개 원칙)": "Public Records Act art. 35 (30-year disclosure rule)",
    "공공기록물법 제35조": "Public Records Act art. 35",
    "공공기록물법 제19조 · 시행령 제25조": "Public Records Act art. 19 · Enf. Decree art. 25",
    "대통령기록물법 제17조 · 영구 보존": "Presidential Records Act art. 17 · permanent",
    "주요 회의·지시 기록 유형": "Meeting and directive records",
    "주요 정책·제도 추진 기록 유형": "Policy and programme records",
    "개인 권리·복지 처리 기록 유형": "Individual rights and welfare records",
    "일반 업무 처리 기록 유형": "General case-work records",
    "보존기간 30년 미만": "Retention under 30 years",
    "미정": "Undecided",
    "LIVE": "LIVE",
    "스냅숏": "Snapshot",
    "휴리스틱": "Heuristic",

    /* ── 2026-12-06: A4 1장 심의 요약 브리핑 · 남은 UI 문구 ── */
    "A4 1장 심의 요약 브리핑(.doc) — 결재용": "One-page review briefing (.doc) — for approval",
    "언어 전환 / Language": "Language",
    "한국어로 보기": "View in Korean",
    "영어로 보기": "View in English",
    "예: 세월호 수습 기록, 국무회의 회의록, 독립운동": "e.g. Sewol ferry recovery records, Cabinet meeting minutes, independence movement",
    "일괄 처리할 문서 선택": "Select records for batch processing",
    "다건 일괄 판정 분포 요약": "Batch decision distribution summary",
    "HITL 승인 게이트 4개": "Four HITL approval gates",
    "검색 결과 목록": "Search results",
    "일괄 판정 결과": "Batch decision results",
    "게이트 검토 상세": "Gate review detail",
    "분류 후보 비교": "Compare classification candidates",
    "원문 보기": "View source text",
    "마스킹 본문": "Masked text"
  };

  /* ══════════════════ 형태 규칙 (숫자·조합 문자열) ══════════════════ */
  var V = { "공개": "Open", "부분공개": "Partial", "비공개": "Closed" };
  var R = { "영구": "Permanent", "준영구": "Semi-permanent", "30년": "30 yrs", "10년": "10 yrs", "5년": "5 yrs", "3년": "3 yrs", "1년": "1 yr" };
  var LV = { "소기능": "unit task", "중기능": "mid-level function", "대기능": "top-level function" };
  var HOW = [
    [/^근거 (\d+)개 키워드$/, function (m) { return m[1] + " evidence keywords"; }],
    [/^공공기록물법 제(\d+)조$/, function (m) { return "Public Records Act art. " + m[1]; }],
    [/^제(\d+)조([①-⑳])$/, function (m) { return "art. " + m[1] + m[2]; }],
    [/^시행령 제(\d+)조$/, function (m) { return "Enf. Decree art. " + m[1]; }],
    [/^(D-\d+) (.+) \(D-(\d+)\)$/, function (m) { return m[1] + " " + tt(m[2]) + " (D-" + m[3] + ")"; }],
    [/^대상: (.+)$/, function (m) { return "target: " + tt(m[1]); }],
    [/^✓ 로컬 생성\(외부 전송 0건\) · (.+)$/, function (m) { return "✓ Generated locally (0 bytes sent) · " + tt(m[1]); }],
    [/^✓ \.ics 생성 · (.+)$/, function (m) { return "✓ .ics created · " + tt(m[1]); }],
    [/^(\d+) \/ (\d+)건 완료 · (.+)$/, function (m) { return m[1] + " / " + m[2] + " done · " + tt(m[3]); }],
    [/^라이브 API (\d+) \/ (\d+)건$/, function (m) { return "Live API " + m[1] + " / " + m[2]; }],
    [/^(.+?) \((소기능|중기능|대기능), 신뢰도 ([\d.]+)\)$/, function (m) { return tt(m[1]) + " (" + LV[m[2]] + ", confidence " + m[3] + ")"; }],
    [/^(.+) · 시행령 (제\d+조[①-⑳]?)$/, function (m) { return tt(m[1]) + " · Enf. Decree " + law(m[2]); }],
    [/^· (.+)$/, function (m) { return "· " + tt(m[1]); }],
    [/^(\d{4})년 생산$/, function (m) { return "produced in " + m[1]; }],
    [/^일치도 (\d+)%$/, function (m) { return "match " + m[1] + "%"; }],
    [/^검색 완료 · (\d+)ms$/, function (m) { return "Search done · " + m[1] + "ms"; }],
    [/^API 응답 (\d+)ms · 모드 (\w+) · 전체 (\d+)건$/, function (m) { return "API " + m[1] + "ms · mode " + m[2] + " · " + m[3] + " total"; }],
    [/^신뢰도 ([\d.]+)$/, function (m) { return "confidence " + m[1]; }],
    [/^후보 (\d+)$/, function (m) { return "Candidate " + m[1]; }],
    [/^(영구|준영구|30년|10년|5년|3년|1년) (\d+)$/, function (m) { return R[m[1]] + " " + m[2]; }],
    [/^([\d,]+) 노드$/, function (m) { return m[1] + " nodes"; }],
    [/^안건 (\d+)건$/, function (m) { return m[1] + " agenda items"; }],
    [/^미확정 G1~G4 (\d+)건$/, function (m) { return m[1] + " undecided G1–G4"; }],
    [/^G(\d) 대기 (\d+)$/, function (m) { return "G" + m[1] + " pending " + m[2]; }],
    [/^기록물 (\d+)건$/, function (m) { return m[1] + " records"; }],
    [/^일정 (\d+)건 \/ 기록물 (\d+)건$/, function (m) { return m[1] + " events / " + m[2] + " records"; }],
    [/^원문 PII (\d+)건$/, function (m) { return "source PII " + m[1]; }],
    [/^(\d+)년 후$/, function (m) { return "in " + m[1] + " yrs"; }],
    [/^(\d+)년 후 · 시행령 (제\d+조[①-⑳]?)$/, function (m) { return "in " + m[1] + " yrs · Enf. Decree " + law(m[2]); }],
    [/^지남 · 시행령 (제\d+조[①-⑳]?)$/, function (m) { return "overdue · Enf. Decree " + law(m[1]); }],
    [/^D-(\d+)$/, function (m) { return "D-" + m[1]; }],
    [/^지남 (\d+)일$/, function (m) { return m[1] + " days overdue"; }],
    [/^(\d[\d,]*)건$/, function (m) { return m[1]; }],
    [/^(\d[\d,]*)건 선택$/, function (m) { return m[1] + " selected"; }],
    [/^(\d+) \/ (\d+)건$/, function (m) { return m[1] + " / " + m[2]; }],
    [/^(\d+) \/ (\d+)건 선택$/, function (m) { return m[1] + " / " + m[2] + " selected"; }],
    [/^(\d+) \/ (\d+) 승인$/, function (m) { return m[1] + " / " + m[2] + " approved"; }],
    [/^(\d+) \/ (\d+)건 · 「(.+)」 처리 중$/, function (m) { return m[1] + " / " + m[2] + " · processing 「" + m[3] + "」"; }],
    [/^(공개|부분공개|비공개) (\d+)건 · ([\d.]+)%$/, function (m) { return V[m[1]] + " " + m[2] + " · " + m[3] + "%"; }],
    [/^(공개|부분공개|비공개) (\d+)건 · ([\d.]+)% · 눌러서 이 조건만 보기$/, function (m) { return V[m[1]] + " " + m[2] + " · " + m[3] + "% · filter to these"; }],
    [/^(영구|준영구|30년|10년|5년|3년|1년) (\d+)건 · ([\d.]+)%$/, function (m) { return R[m[1]] + " " + m[2] + " · " + m[3] + "%"; }],
    [/^(영구|준영구|30년|10년|5년|3년|1년) (\d+)건 · ([\d.]+)% · 눌러서 이 조건만 보기$/, function (m) { return R[m[1]] + " " + m[2] + " · " + m[3] + "% · filter to these"; }],
    [/^필터 없음 · 전체 (\d+)건 · 100% 누적 막대$/, function (m) { return "No filter · all " + m[1] + " · 100% stacked"; }],
    [/^(.+) \((\d+) \/ (\d+)건\)$/, function (m) { return tt(m[1]) + " (" + m[2] + " / " + m[3] + ")"; }],
    [/^제(\d)호 (.+?) · 사유 확인 (\d+)건$/, function (m) { return "Art. 9(1)" + m[1] + " " + tt(m[2]) + " · " + m[3] + " matched"; }],
    [/^제(\d)호 (.+?) · 사유 확인 (\d+)건 · 눌러서 근거 보기$/, function (m) { return "Art. 9(1)" + m[1] + " " + tt(m[2]) + " · " + m[3] + " matched · show evidence"; }],
    [/^제(\d)호 (.+?) · 보존기간 (.+?) · (\d+)건$/, function (m) { return "Art. 9(1)" + m[1] + " " + tt(m[2]) + " · " + (R[m[3]] || m[3]) + " · " + m[4]; }],
    [/^제(\d)호 (.+?) · 보존기간 (.+?) · (\d+)건 · 눌러서 근거 보기$/, function (m) { return "Art. 9(1)" + m[1] + " " + tt(m[2]) + " · " + (R[m[3]] || m[3]) + " · " + m[4] + " · show evidence"; }],
    [/^(제\d호 .+?) · (\d+)건 · 눌러서 근거 보기$/, function (m) { return tt(m[1]) + " · " + m[2] + " · show evidence"; }],
    [/^(.+) · (\d+)년 · (\d+)년 경과$/, function (m) { return tt(m[1]) + " · " + m[2] + " · " + m[3] + " yrs old"; }],
    [/^(.+) · (\d+)년 생산$/, function (m) { return tt(m[1]) + " · produced " + m[2]; }],
    [/^(\d+)년 경과$/, function (m) { return m[1] + " yrs old"; }],
    [/^원문 (\d+)자$/, function (m) { return m[1] + "-char source"; }],
    [/^([\d,]+)자$/, function (m) { return m[1] + " chars"; }],
    [/^신뢰도 ([\d.]+%)$/, function (m) { return "confidence " + m[1]; }],
    [/^(.+?) · 신뢰도 ([\d.]+)$/, function (m) { return tt(m[1]) + " · confidence " + m[2]; }],
    [/^(소기능|중기능|대기능) · 신뢰도 ([\d.]+) · 근거 「(.+)」$/, function (m) { return LV[m[1]] + " · confidence " + m[2] + " · evidence 「" + m[3] + "」"; }],
    [/^(소기능|중기능|대기능) · 신뢰도 ([\d.]+)$/, function (m) { return LV[m[1]] + " · confidence " + m[2]; }],
    [/^합 ([\d.]+)$/, function (m) { return "sum " + m[1]; }],
    [/^(\d+)순위$/, function (m) { return "rank " + m[1]; }],
    [/^(\d+)순위 대비$/, function (m) { return "vs. rank 1"; }],
    [/^(\d+)개 · ([\d.]+)$/, function (m) { return m[1] + " kws · " + m[2]; }],
    [/^(\d+)건 탐지$/, function (m) { return m[1] + " detected"; }],
    [/^(\d[\d,]*)건 · (.+)$/, function (m) { return m[1] + " · " + tt(m[2]); }],
    [/^(.+) \.mcp\.json 설정 복사$/, function (m) { return m[1] + " .mcp.json — copy settings"; }],
    [/^(.+) CLI 명령 복사$/, function (m) { return m[1] + " CLI — copy command"; }],
    [/^도구 (\d+)$/, function (m) { return m[1] + " tools"; }],
    [/^(\d+)년 (\d+)월 (\d+)일$/, function (m) { return m[1] + "-" + (m[2].length < 2 ? "0" + m[2] : m[2]) + "-" + (m[3].length < 2 ? "0" + m[3] : m[3]); }],
    [/^(.+) · D-(\d+)$/, function (m) { return tt(m[1]) + " · D-" + m[2]; }],
    [/^(.+) · (\d+)건$/, function (m) { return tt(m[1]) + " · " + m[2]; }],
    [/^사유 확인 (\d+)건$/, function (m) { return m[1] + " matched"; }],
    [/^제(\d+)호 (.+)$/, function (m) { return "Art. 9(1)" + m[1] + " " + tt(m[2]); }],
  ];

  /* 법조문 표기: 제32조① → art. 32① */
  /* 동적 표기: 근거 2개 키워드 → 2 evidence keywords */
  function law(s) {
    return String(s).replace(/제(\d+)조/g, "art. $1");
  }
  function tt(x) { var o = tr(x); return o == null ? x : o; }

  function hasHangul(s) { return /[가-힣]/.test(s); }

  function tr(s, depth) {
    if (s == null) return s;
    var key = String(s).replace(/\s+/g, " ").trim();
    if (!key || !hasHangul(key)) return key;
    if (Object.prototype.hasOwnProperty.call(EN, key)) return EN[key];
    for (var i = 0; i < HOW.length; i++) {
      var m = key.match(HOW[i][0]);
      if (m) {
        try {
          var out = HOW[i][1](m);
          if (out != null) return String(out).replace(/\s+/g, " ").trim();
        } catch (e) { /* noop */ }
      }
    }
    /* 조립 문자열: " · "로 나눈 조각이 모두 번역되면 문장 전체를 번역합니다. */
    if ((depth || 0) < 2 && key.indexOf(" · ") > -1) {
      var parts = key.split(" · "), outs = [], ok = true;
      for (var j = 0; j < parts.length; j++) {
        var q = tr(parts[j], (depth || 0) + 1);
        if (q == null) { ok = false; break; }
        outs.push(q);
      }
      if (ok) return outs.join(" · ");
    }
    return null;
  }

  /* ══════════════════ DOM 적용 ══════════════════ */
  function translateTextNode(node) {
    var raw = node.nodeValue;
    if (raw == null) return;
    if (!("__koText" in node) || node.__koText == null) node.__koText = raw;
    var src = node.__koText;
    if (current === "ko") {
      if (raw !== src) node.nodeValue = src;
      return;
    }
    if (!hasHangul(src)) return;
    var pre = node.parentElement && node.parentElement.closest ? node.parentElement.closest("pre") : null;
    if (pre && !/^\s*(#|::)/.test(src)) return;
    var lead = (src.match(/^\s*/) || [""])[0];
    var trail = (src.match(/\s*$/) || [""])[0];
    var core = src.trim();
    var out = tr(core);
    if (out != null) out = padEn(node, out, lead, trail);
    else if (current === "en" && !lead) out = padEn(node, core, lead, trail);
    var next = out == null ? src : lead + out + trail;
    if (raw !== next) node.nodeValue = next;
  }


  /* 한·영 표기 차이 보정 — 한국어는 조사가 붙어 <b> 경계에 띄어쓰기가 없지만
     영어는 단어 사이 공백이 필요합니다. 앞뒤 인라인 요소와 맞닿은 곳에만 공백을 넣습니다. */
  function edgeNeedsSpace(node, ch, dir) {
    if (!/[A-Za-z0-9(\[]/.test(ch)) return false;
    var sib = dir === "lead" ? node.previousSibling : node.nextSibling;
    if (!sib) return false;
    var t = sib.nodeType === 3 ? sib.nodeValue : (sib.nodeType === 1 ? sib.textContent : "");
    if (t == null) return false;
    return dir === "lead" ? /\S$/.test(t) : /^\S/.test(t);
  }
  function padEn(node, out, lead, trail) {
    if (!out) return out;
    var o = out;
    if (!lead && !/^\s/.test(o) && /^[A-Za-z0-9(\[]/.test(o) && edgeNeedsSpace(node, o.charAt(0), "lead")) o = " " + o;
    if (!trail && !/\s$/.test(o) && /[A-Za-z0-9)\].]$/.test(o) && edgeNeedsSpace(node, o.charAt(o.length - 1), "trail")) o = o + " ";
    return o;
  }

  function walk(root) {
    if (!root) return;
    var stack = [root];
    while (stack.length) {
      var el = stack.pop();
      if (el.nodeType === 3) { translateTextNode(el); continue; }
      if (el.nodeType !== 1 && el.nodeType !== 9 && el.nodeType !== 11) continue;
      /* TEXTAREA·OPTION처럼 본문을 번역하지 않는 요소도 placeholder·aria-label은 번역합니다. */
      if (el.nodeType === 1 && el.getAttribute) translateAttrs(el);
      if (el.nodeType === 1 && SKIP[el.tagName]) continue;
      if (el.nodeType === 1 && el.getAttribute && el.getAttribute("data-en-html") != null) {
        if (el.__naraHtmlKo == null) el.__naraHtmlKo = el.innerHTML;
        var h = current === "en" ? el.getAttribute("data-en-html") : el.__naraHtmlKo;
        if (el.innerHTML !== h) el.innerHTML = h;  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — data-en-html(정적 페이지 번역 속성)과 원문 innerHTML 복원만 — 사용자 입력 아님
        continue;
      }
      var c = el.childNodes;
      if (c && c.length) for (var i = c.length - 1; i >= 0; i--) stack.push(c[i]);
    }
  }

  function translateAttrs(el) {
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i];
      var v = el.getAttribute(a);
      if (!v || !hasHangul(v)) continue;
      if (!el.__koAttr) el.__koAttr = {};
      if (el.__koAttr[a] == null) el.__koAttr[a] = v;
      var src = el.__koAttr[a];
      if (current === "ko") { if (v !== src) el.setAttribute(a, src); continue; }
      var out = tr(src);
      if (out == null) continue;
      if (v !== out) el.setAttribute(a, out);
    }
  }

  function setTitle() {
    if (current === "en") {
      document.title = "NARA-AI — AI-powered intelligent search, classification and use of national records";
      var d = document.querySelector('meta[name="description"]');
      if (d) d.setAttribute("content", "An 11-stage AI pipeline linking collection, OCR, classification, metadata, declassification and search for national records. 47 tools across 5 MCP servers, a 17,634-node BRM taxonomy, batch processing and four HITL gates, all in the browser.");
    } else {
      document.title = "NARA-AI — AI 기반 국가기록물 지능형 검색·분류·활용 체계";
    }
  }

  function apply(lang) {
    applying = true;
    current = lang === "en" ? "en" : "ko";
    document.documentElement.lang = current;
    document.documentElement.setAttribute("data-lang", current);
    setTitle();
    walk(document.body);
    var btns = document.querySelectorAll("[data-lang-btn]");
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute("data-lang-btn") === current;
      btns[i].setAttribute("aria-pressed", on ? "true" : "false");
      btns[i].classList.toggle("is-on", on);
    }
    applying = false;
    try { window.dispatchEvent(new CustomEvent("nara:lang", { detail: { lang: current } })); } catch (e) { /* noop */ }
  }

  function setLang(lang, save) {
    apply(lang);
    if (save !== false) { try { localStorage.setItem(KEY, current); } catch (e) { /* noop */ } }
    /* 직접 고른 언어를 URL 에도 남긴다 — 링크를 복사해도 같은 언어로 열린다(?q= 등 다른 쿼리는 보존) */
    if (save !== false) {
      try {
        var u = new URL(location.href);
        u.searchParams.set("lang", current);
        history.replaceState(null, "", u.pathname + u.search + u.hash);
      } catch (e) { /* noop */ }
    }
  }

  /* 동적으로 다시 그려지는 영역(표·카드·게이트)도 같은 언어로 유지 */
  function watch() {
    if (observer || !("MutationObserver" in window)) return;
    var timer = null;
    observer = new MutationObserver(function () {
      if (applying || current === "ko") return;
      if (timer) return;
      timer = window.setTimeout(function () {
        timer = null;
        apply(current);
      }, 90);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  function init() {
    var btns = document.querySelectorAll("[data-lang-btn]");
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener("click", function (e) {
        e.preventDefault();
        setLang(this.getAttribute("data-lang-btn"));
      });
    }
    var saved = null;
    try { saved = localStorage.getItem(KEY); } catch (e) { /* noop */ }
    var qs = null;
    try { qs = new URLSearchParams(location.search).get("lang"); } catch (e) { /* noop */ }
    /* ?lang= → 저장값 → 접속 환경 자동 판별(Asia/Seoul 또는 ko* = 한국어, 그 외 = 영어) */
    var start = (qs === "en" || qs === "ko") ? qs
      : (saved === "en" || saved === "ko") ? saved
      : (function () {
        try {
          var tz = "";
          try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { tz = ""; }
          var nl = ((navigator.languages && navigator.languages[0]) || navigator.language || "").toLowerCase();
          if (tz === "Asia/Seoul" || nl.indexOf("ko") === 0) return "ko";
        } catch (e) { /* noop */ }
        return "en";
      })();
    if (start === "en") apply("en");
    else apply("ko");
    watch();
  }

  window.NARA_LANG = { get: function () { return current; }, set: setLang, t: function (s) { return tr(s) || s; } };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
