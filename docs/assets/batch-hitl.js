/* ─────────────────────────────────────────────────────────────
   NARA-AI · 다건 일괄 파이프라인 + 4대 HITL 게이트 체험
   - 라이브 Vercel API(/classify · /pii/detect · /redaction/review) 병렬 호출
   - 연결 실패·한도·오프라인 시 내장 실측 스냅숏 → 로컬 휴리스틱 순으로 폴백
   - 결과 표 · UTF-8 BOM CSV · 공문서(.doc) 내려받기
   ───────────────────────────────────────────────────────────── */
(function () {
  "use strict";

  var API = "https://nara-ai-project.vercel.app";
  var SNAP_AT = "2026-12-05 08:25 KST";
  var $ = function (id) { return document.getElementById(id); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function stamp(d) {
    d = d || new Date();
    return String(d.getFullYear()) + pad2(d.getMonth() + 1) + pad2(d.getDate()) + "-" + pad2(d.getHours()) + pad2(d.getMinutes());
  }
  function hhmmss(d) { return pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds()); }

  /* ══════════════════ 프리셋 ══════════════════ */
  var PRESETS = [
    {
      id: "D-01", title: "국무회의 회의록 철 (1988)", agency: "국무조정실", year: 1988, years: 38,
      content: "국무회의 안건과 대통령 지시사항, 부처 협의 내용을 담은 회의록 철. 후속 조치 이행 상황을 함께 기록하였다."
    },
    {
      id: "D-02", title: "일제강점기 토지대장 디지털화 (1918)", agency: "국가기록원", year: 1918, years: 108,
      content: "국가기록원은 일제강점기 토지대장 30만 건을 디지털화하였다. 토지조사 사업 관련 토지대장과 지적 원도를 스캔하고 OCR로 텍스트를 추출하였다."
    },
    {
      id: "D-03", title: "참전유공자 수당 지급 대장 (1995)", agency: "국가보훈부", year: 1995, years: 31,
      content: "참전유공자 수당 지급 대장. 신청인 박정수(010-2345-6789, 주민등록번호 550612-1234567)에게 계좌번호 351-0123-4567로 수당 32만 원을 지급하였다. 1995년 4월 지급분."  // nextsast:ignore ULTRA-PII-KR-001, ULTRA-PII-KR-004, ULTRA-PII-KR-005 — 체험 데모 PRESETS의 가상 인물 표본(박정수·550612-1234567·계좌번호) — 실제 개인정보 아님
    },
    {
      id: "D-04", title: "개인정보 유출 사고 대응 결과 보고 (2025)", agency: "행정안전부", year: 2025, years: 1,
      content: "2025년 3월 민원포털 개인정보 유출 사고 대응 결과 보고. 유출 의심 계정 1,204건 중 87건에서 주민등록번호와 연락처가 노출되었다. 신고자 김민지(010-9876-5432)의 이메일 minji.kim@example.go.kr 로 안내문을 발송하였다."  // nextsast:ignore ULTRA-PII-KR-004 — 체험 데모 PRESETS의 가상 인물 표본 전화번호(김민지 010-9876-5432) — 실제 개인정보 아님
    },
    {
      id: "D-05", title: "재난 대응 매뉴얼 — 화재·지진 (2024)", agency: "소방청", year: 2024, years: 2,
      content: "화재·지진 등 재난 발생 시 현장 대응 절차와 장비 운용 지침. 상황실 보고 체계, 대피 유도 요령, 복구 지원 절차를 단계별로 기술하였다."
    }
  ];

  /* ══════════════════ 내장 실측 스냅숏 (위 API로 직접 측정) ══════════════════ */
  var SNAP = {"D-01":{"classify":{"top":{"brm_name":"대통령국무총리지시사항관리","brm_level":"소기능","brm_path":"일반공공행정 >> 국정운영 >> 국정통할보좌 >> 국정관리지원 >> 대통령국무총리지시사항관리","confidence":0.99,"matched_keywords":["대통령","지시사항","사항"]},"total":1963,"results":[{"rank":1,"name":"대통령국무총리지시사항관리","level":"소기능","path":"일반공공행정 >> 국정운영 >> 국정통할보좌 >> 국정관리지원 >> 대통령국무총리지시사항관리","confidence":0.99},{"rank":2,"name":"대통령기록관리 제도기획","level":"소기능","path":"일반공공행정 >> 일반행정 >> 국가기록물 >> 대통령기록관리 >> 대통령기록관리 제도기획","confidence":0.944},{"rank":3,"name":"대통령기록관리시스템 운영","level":"소기능","path":"일반공공행정 >> 일반행정 >> 국가기록물 >> 대통령기록관리 >> 대통령기록관리시스템 운영","confidence":0.944},{"rank":4,"name":"대통령기록물 서비스 제공","level":"소기능","path":"일반공공행정 >> 일반행정 >> 국가기록물 >> 대통령기록관리 >> 대통령기록물 서비스 제공","confidence":0.944}]},"pii":{"count":0,"detections":[],"masked_content":"국무회의 안건과 대통령 지시사항, 부처 협의 내용을 담은 회의록 철. 후속 조치 이행 상황을 함께 기록하였다.","original_length":61},"redaction":{"recommendation":"공개","confidence":0.85,"reasoning":"생산 후 38년 경과 → 30년 원칙적 공개 대상","legal_basis":"공공기록물법 제35조 (30년 경과 기록물 공개 원칙)","security_concerns":[]}},"D-02":{"classify":{"top":{"brm_name":"국가기록물","brm_level":"대기능","brm_path":"일반공공행정 >> 일반행정 >> 국가기록물","confidence":0.99,"matched_keywords":["국가기록","국가","기록","기록물"]},"total":2902,"results":[{"rank":1,"name":"국가기록물","level":"대기능","path":"일반공공행정 >> 일반행정 >> 국가기록물","confidence":0.99},{"rank":2,"name":"기록물 정보화 계획","level":"소기능","path":"일반공공행정 >> 일반행정 >> 국가기록물 >> 기록물 활용 >> 기록물 정보화 계획","confidence":0.93},{"rank":3,"name":"대통령기록관리 제도기획","level":"소기능","path":"일반공공행정 >> 일반행정 >> 국가기록물 >> 대통령기록관리 >> 대통령기록관리 제도기획","confidence":0.79},{"rank":4,"name":"대통령기록관리시스템 운영","level":"소기능","path":"일반공공행정 >> 일반행정 >> 국가기록물 >> 대통령기록관리 >> 대통령기록관리시스템 운영","confidence":0.79}]},"pii":{"count":0,"detections":[],"masked_content":"국가기록원은 일제강점기 토지대장 30만 건을 디지털화하였다. 토지조사 사업 관련 토지대장과 지적 원도를 스캔하고 OCR로 텍스트를 추출하였다.","original_length":79},"redaction":{"recommendation":"공개","confidence":0.85,"reasoning":"생산 후 108년 경과 → 30년 원칙적 공개 대상","legal_basis":"공공기록물법 제35조 (30년 경과 기록물 공개 원칙)","security_concerns":[]}},"D-03":{"classify":{"top":{"brm_name":"참전유공자 지원","brm_level":"소기능","brm_path":"사회복지 >> 보훈 >> 제대군인 >> 제대군인교류협력 >> 참전유공자 지원","confidence":0.99,"matched_keywords":["참전유공","참전유공자","유공자","참전","유공"]},"total":1807,"results":[{"rank":1,"name":"참전유공자 지원","level":"소기능","path":"사회복지 >> 보훈 >> 제대군인 >> 제대군인교류협력 >> 참전유공자 지원","confidence":0.99},{"rank":2,"name":"국가유공자 등 안장지원","level":"소기능","path":"사회복지 >> 보훈 >> 지방보훈행정 >> 유공자 등록 및 보상지원 >> 국가유공자 등 안장지원","confidence":0.99},{"rank":3,"name":"국가유공자 등의 요양,양로,양육 지원 시책","level":"소기능","path":"사회복지 >> 보훈 >> 보훈복지 >> 보훈복지사업 >> 국가유공자 등의 요양,양로,양육 지원 시책","confidence":0.99},{"rank":4,"name":"국가유공자 복지시설의 관리.운영","level":"소기능","path":"사회복지 >> 보훈 >> 보훈복지 >> 보훈복지사업 >> 국가유공자 복지시설의 관리.운영","confidence":0.99}]},"pii":{"count":4,"detections":[{"type":"resident_id","name":"주민등록번호","severity":"critical","masked":"55************"},{"type":"phone","name":"전화번호","severity":"high","masked":"01***********"},{"type":"account","name":"계좌번호","severity":"high","masked":"01***********"},{"type":"account","name":"계좌번호","severity":"high","masked":"35***********"}],"masked_content":"참전유공자 수당 지급 대장. 신청인 박정수(01***********, 주민등록번호 55************)에게 계좌번호 35***********로 수당 32만 원을 지급하였다. 1995년 4월 지급분.","original_length":114},"redaction":{"recommendation":"부분공개","confidence":0.85,"reasoning":"생산 후 31년 경과 → 30년 원칙적 공개 대상. PII 4건 탐지 → 가명처리 후 부분공개","legal_basis":"공공기록물법 제35조 (30년 경과 기록물 공개 원칙)","security_concerns":[]}},"D-04":{"classify":{"top":{"brm_name":"개인정보 유출 대응","brm_level":"소기능","brm_path":"일반공공행정 >> 개인정보 >> 개인정보보호 >> 조사조정 >> 개인정보 유출 대응","confidence":0.99,"matched_keywords":["개인정보","인정","유출","대응"]},"total":3540,"results":[{"rank":1,"name":"개인정보 유출 대응","level":"소기능","path":"일반공공행정 >> 개인정보 >> 개인정보보호 >> 조사조정 >> 개인정보 유출 대응","confidence":0.99},{"rank":2,"name":"개인정보 침해 대응","level":"소기능","path":"일반공공행정 >> 개인정보 >> 개인정보보호 >> 조사조정 >> 개인정보 침해 대응","confidence":0.99},{"rank":3,"name":"주민등록번호변경제도 운영","level":"소기능","path":"일반공공행정 >> 지방행정·재정지원 >> 지방행정 >> 주민제도 >> 주민등록번호변경제도 운영","confidence":0.99},{"rank":4,"name":"개인정보보호 기본계획 및 연차보고서에 관한 사항","level":"소기능","path":"일반공공행정 >> 개인정보 >> 개인정보보호 >> 개인정보정책 >> 개인정보보호 기본계획 및 연차보고서에 관한 사항","confidence":0.99}]},"pii":{"count":3,"detections":[{"type":"phone","name":"전화번호","severity":"high","masked":"01***********"},{"type":"email","name":"이메일","severity":"medium","masked":"mi*********************"},{"type":"account","name":"계좌번호","severity":"high","masked":"01***********"}],"masked_content":"2025년 3월 민원포털 개인정보 유출 사고 대응 결과 보고. 유출 의심 계정 1,204건 중 87건에서 주민등록번호와 연락처가 노출되었다. 신고자 김민지(01***********)의 이메일 mi********************* 로 안내문을 발송하였다.","original_length":144},"redaction":{"recommendation":"비공개 유지","confidence":0.6,"reasoning":"PII 3건 탐지","legal_basis":"공공기록물법 제35조","security_concerns":[]}},"D-05":{"classify":{"top":{"brm_name":"재난현장 대응","brm_level":"소기능","brm_path":"공공질서및안전 >> 안전관리 >> 재난상황 >> 중앙119 상황관리 >> 재난현장 대응","confidence":0.99,"matched_keywords":["재난현장","재난","대응","현장"]},"total":10435,"results":[{"rank":1,"name":"재난현장 대응","level":"소기능","path":"공공질서및안전 >> 안전관리 >> 재난상황 >> 중앙119 상황관리 >> 재난현장 대응","confidence":0.99},{"rank":2,"name":"방재기술연구 지원 및 과제 관리","level":"소기능","path":"공공질서및안전 >> 안전관리 >> 복구지원 >> 재난관리 >> 방재기술연구 지원 및 과제 관리","confidence":0.863},{"rank":3,"name":"방재기술연구 지원 및 과제 관리","level":"소기능","path":"공공질서및안전 >> 안전관리 >> 복구지원 >> 재난관리 >> 방재기술연구 지원 및 과제 관리","confidence":0.863},{"rank":4,"name":"기후변화 대응 재난관리 종합대책 추진","level":"소기능","path":"공공질서및안전 >> 안전관리 >> 복구지원 >> 기후변화대응 >> 기후변화 대응 재난관리 종합대책 추진","confidence":0.828}]},"pii":{"count":0,"detections":[],"masked_content":"화재·지진 등 재난 발생 시 현장 대응 절차와 장비 운용 지침. 상황실 보고 체계, 대피 유도 요령, 복구 지원 절차를 단계별로 기술하였다.","original_length":78},"redaction":{"recommendation":"비공개 유지","confidence":0.6,"reasoning":"특별한 공개 제한 사유 없음","legal_basis":"공공기록물법 제35조","security_concerns":[]}}};

  /* ══════════════════ 정규화 유틸 ══════════════════ */
  var SEV_RANK = { resident_id: 0, passport: 1, driver_license: 2, phone: 3, email: 4, account: 5 };

  /* 계좌번호 정규식(3~4-2~6-2~6)은 010-1234-5678 같은 휴대전화도 함께 잡는다.
     같은 마스킹 문자열을 휴대전화가 이미 잡았다면 계좌번호 쪽 중복 탐지를 제거한다. */
  function dedupePii(list) {
    var phones = {};
    (list || []).forEach(function (d) { if (d.type === "phone") phones[d.masked] = true; });
    var removed = 0;
    var out = (list || []).filter(function (d) {
      if (d.type === "account" && phones[d.masked]) { removed++; return false; }
      return true;
    });
    out.sort(function (a, b) {
      return (SEV_RANK[a.type] == null ? 9 : SEV_RANK[a.type]) - (SEV_RANK[b.type] == null ? 9 : SEV_RANK[b.type]);
    });
    return { list: out, removed: removed };
  }

  // BRM 키워드는 겹치는 토큰이 함께 온다(예: '지시사항'과 '사항', '국가기록'과 '국가').
  // 화면의 '근거 키워드'는 서로 다른 근거만 남긴다 — 겹쳐 보이면 '사항사항'처럼 오타로 읽힌다.
  function kwList(pool) {
    var list = [];
    (pool || []).forEach(function (k) {
      var s = String(k == null ? "" : k).trim();
      if (s && list.indexOf(s) === -1) list.push(s);
    });
    return list.filter(function (s) {
      return !list.some(function (o) { return o !== s && o.length > s.length && o.indexOf(s) !== -1; });
    });
  }

  function normBrm(raw) {
    var t = raw && raw.top ? raw.top : raw;
    if (!t || !t.brm_path) return null;
    var path = String(t.brm_path).split(">>").map(function (s) { return s.trim(); }).filter(Boolean);
    return {
      name: path[path.length - 1] || t.brm_name || "",
      level: t.brm_level || "",
      path: path,
      confidence: t.confidence != null ? Number(t.confidence) : null,
      keywords: kwList(t.matched_keywords),
      total: raw && raw.total != null ? raw.total : null,
      alts: ((raw && raw.results) || []).slice(0, 4).map(function (x, i) {
        return {
          rank: x.rank || i + 1,
          name: x.name || String(x.path || "").split(">>").pop().trim(),
          level: x.level || "",
          path: x.path ? String(x.path).split(">>").map(function (s) { return s.trim(); }).filter(Boolean) : [],
          confidence: x.confidence != null ? Number(x.confidence) : null,
          score: x.score != null ? Number(x.score) : null,
          keywords: kwList(x.matched_keywords)
        };
      })
    };
  }

  function normPii(raw) {
    var dd = dedupePii((raw && raw.detections) || []);
    return {
      count: dd.list.length,
      removed: dd.removed,
      types: dd.list,
      masked: raw && raw.masked_content != null ? raw.masked_content : "",
      length: raw && raw.original_length != null ? raw.original_length : null,
      empty: dd.list.length === 0
    };
  }

  var VERDICT = {
    "open": { key: "open", label: "공개" },
    "partial": { key: "partial", label: "부분공개" },
    "closed": { key: "closed", label: "비공개" }
  };
  function verdictOf(rec) {
    if (!rec) return null;
    var k = String(rec).replace(/\s+/g, "");
    if (k === "공개") return VERDICT.open;
    if (k === "부분공개") return VERDICT.partial;
    return VERDICT.closed;
  }
  function normRed(raw) {
    if (!raw || !raw.recommendation) return null;
    return {
      verdict: verdictOf(raw.recommendation),
      raw: raw.recommendation,
      confidence: raw.confidence != null ? Number(raw.confidence) : null,
      reasoning: raw.reasoning || "",
      legal: raw.legal_basis || "",
      concerns: raw.security_concerns || []
    };
  }

  /* 공개 판정 근거의 "PII N건"은 엔진 원문 기준이라, 중복 유형을 정리한 표시 건수와 맞춥니다. */
  function alignRed(red, pii) {
    if (!red || !pii || pii.heuristic) return red;
    var n = pii.count;
    red.reasoning = String(red.reasoning || "").replace(/PII\s*\d+\s*건/g, "PII " + n + "건");
    return red;
  }

  /* ══════════════════ 로컬 폴백 (직접 입력 문서 · API 불가 시) ══════════════════ */
  var PII_RULES = [
    { type: "resident_id", name: "주민등록번호", sev: "critical", re: /[0-9]{6}-[1-4][0-9]{6}/g },
    { type: "passport", name: "여권번호", sev: "critical", re: /\b[A-Z]{1,2}[0-9]{7,8}\b/g },
    { type: "driver_license", name: "운전면허번호", sev: "critical", re: /\b[0-9]{2}-[0-9]{6}-[0-9]{2}\b/g },
    { type: "phone", name: "전화번호", sev: "high", re: /01[0-9]-?[0-9]{3,4}-?[0-9]{4}/g },
    { type: "email", name: "이메일", sev: "medium", re: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g },
    { type: "account", name: "계좌번호", sev: "high", re: /[0-9]{3,4}-[0-9]{2,6}-[0-9]{2,6}/g }
  ];
  function localPii(text) {
    var text0 = String(text || "");
    var hits = [];
    PII_RULES.forEach(function (r) {
      var m;
      r.re.lastIndex = 0;
      while ((m = r.re.exec(text0)) !== null) {
        hits.push({ start: m.index, end: m.index + m[0].length, text: m[0], type: r.type, name: r.name, sev: r.sev });
        if (m.index === r.re.lastIndex) r.re.lastIndex++;
      }
    });
    hits.sort(function (a, b) { return a.start - b.start || a.end - b.end; });
    var taken = [], accepted = [];
    hits.forEach(function (h) {
      var overlap = taken.some(function (t) { return h.start < t.end && t.start < h.end; });
      if (overlap) return;
      taken.push(h); accepted.push(h);
    });
    accepted.sort(function (a, b) { return a.start - b.start; });
    var masked = text0;
    for (var i = accepted.length - 1; i >= 0; i--) {
      var h = accepted[i];
      var mk = h.text.slice(0, 2) + new Array(Math.max(1, h.text.length - 1)).join("*");
      masked = masked.slice(0, h.start) + mk + masked.slice(h.end);
    }
    var dets = dedupePii(accepted.map(function (h) {
      return { type: h.type, name: h.name, severity: h.sev, masked: h.text.slice(0, 2) + new Array(Math.max(1, h.text.length - 1)).join("*") };
    }));
    return {
      count: dets.list.length, removed: dets.removed, types: dets.list, masked: masked,
      length: text0.length, empty: dets.list.length === 0, heuristic: true
    };
  }
  function localVerdict(doc, pii) {
    var y = Number(doc.years) || 0;
    var open = y >= 30;
    var parts = [];
    if (open) parts.push("생산 후 " + y + "년 경과 → 30년 원칙적 공개 대상");
    else parts.push("생산 후 " + y + "년 경과 → 아직 30년 공개 원칙 미도달");
    var v = open ? "open" : "closed";
    if (pii && pii.count > 0) {
      if (/국가안보|군사기밀|외교비밀|수사기밀/.test(doc.content)) {
        v = "closed"; parts.push("비공개 사유 키워드 포함");
      } else if (open) {
        v = "partial"; parts.push("PII " + pii.count + "건 탐지 → 가명처리 후 부분공개");
      } else {
        parts.push("PII " + pii.count + "건 탐지");
      }
    } else if (!open) {
      parts.push("특별한 공개 제한 사유는 확인되지 않음");
    }
    return {
      verdict: VERDICT[v], raw: VERDICT[v].label + (v === "closed" ? " 유지" : ""),
      confidence: null, reasoning: parts.join(". "),
      legal: open ? "공공기록물법 제35조 (30년 경과 기록물 공개 원칙)" : "공공기록물법 제35조",
      concerns: [], heuristic: true
    };
  }

  /* ══════════════════ API ══════════════════ */
  function apiPost(path, body, timeoutMs) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 12000);
    var t0 = (window.performance && performance.now) ? performance.now() : Date.now();
    return fetch(API + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctrl.signal
    }).then(function (res) {
      return res.text().then(function (txt) {
        clearTimeout(timer);
        var ms = Math.round(((window.performance && performance.now) ? performance.now() : Date.now()) - t0);
        if (!res.ok) throw new Error("HTTP " + res.status);
        var data;
        try { data = JSON.parse(txt); } catch (e) { throw new Error("응답 형식 오류"); }
        return { data: data, ms: ms };
      });
    }, function (err) { clearTimeout(timer); throw err; });
  }

  function health() {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, 6000);
    return fetch(API + "/health", { signal: ctrl.signal }).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }, function (e) { clearTimeout(timer); throw e; });
  }

  /* ══════════════════ 일괄 처리 상태 ══════════════════ */
  var batch = {
    docs: PRESETS.map(function (p) { return Object.assign({}, p, { checked: true, preset: true }); }),
    results: {},
    order: PRESETS.map(function (p) { return p.id; }),
    running: false,
    customSeq: 0
  };

  /* ---------- 문서 목록 ---------- */
  function renderDocs() {
    var box = $("batchDocs");
    if (!box) return;
    box.innerHTML = batch.docs.map(function (d, i) {  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — batch.docs의 모든 필드를 esc()로 이스케이프해 조립
      var checked = d.checked ? "true" : "false";
      return '<div class="doc-item" role="checkbox" tabindex="0" aria-checked="' + checked + '" data-id="' + esc(d.id) + '">' +
        '<span class="box" aria-hidden="true"></span>' +
        '<span><span class="dt">' + esc(d.title) + '</span>' +
        '<span class="dm"><span><b>' + esc(d.agency || "기관 미상") + '</b></span><span>' + esc(d.year || "—") + '년 생산</span><span>' + esc(d.content.length) + '자</span></span>' +
        '<span class="preview">' + esc(d.content) + '</span></span>' +
        (d.preset ? "" : '<button class="del" type="button" data-del="' + esc(d.id) + '" aria-label="' + esc(d.title) + ' 삭제">삭제</button>') +
        '</div>';
    }).join("");
    var n = batch.docs.filter(function (d) { return d.checked; }).length;
    var cb = $("batchCount");
    if (cb) cb.textContent = n + " / " + batch.docs.length + "건 선택";
    var run = $("batchRun");
    if (run) run.textContent = (n === 5 ? "5건" : n + "건") + " 일괄 실행";
  }

  function toggleDoc(id, force) {
    var d = batch.docs.filter(function (x) { return x.id === id; })[0];
    if (!d) return;
    d.checked = typeof force === "boolean" ? force : !d.checked;
    renderDocs();
  }

  /* ---------- 진행 ---------- */
  function progress(on, done, total, label) {
    var p = $("batchProgress");
    if (!p) return;
    p.className = "progress" + (on ? " on" : "");
    var bar = p.querySelector("i");
    if (bar) bar.style.setProperty("--p", total ? (done / total) : 0);
    var t = $("batchProgressText");
    if (t) t.textContent = label || (done + " / " + total + "건 완료");
  }

  function setBatchMode(kind, text) {
    var el = $("batchMode");
    if (!el) return;
    el.innerHTML = '<span class="pill ' + kind + '"><i class="dot" aria-hidden="true"></i>' + esc(text) + "</span>";  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — kind는 호출 상수, text는 esc(text)로 이스케이프
  }

  /* ---------- 한 문서 처리 ---------- */
  function processDoc(doc) {
    var snap = SNAP[doc.id] || null;
    var jobs = [
      apiPost("/classify", { title: doc.title, content: doc.content, agency: doc.agency || "" }),
      apiPost("/pii/detect", { content: doc.content }),
      apiPost("/redaction/review", { title: doc.title, content: doc.content, years_since_creation: Number(doc.years) || 0 })
    ];
    return Promise.all(jobs.map(function (p) {
      return p.then(function (v) { return { ok: true, v: v }; }, function (e) { return { ok: false, e: e }; });
    })).then(function (r) {
      var src = { brm: "none", pii: "none", red: "none" };
      var ms = {};
      var brm = null, pii = null, red = null;

      if (r[0].ok) { brm = normBrm(r[0].v.data); ms.brm = r[0].v.ms; src.brm = brm ? "live" : "none"; }
      else if (snap && snap.classify) { brm = normBrm(snap.classify); src.brm = "snap"; }

      if (r[1].ok) { pii = normPii(r[1].v.data); ms.pii = r[1].v.ms; src.pii = "live"; }
      else if (snap && snap.pii) { pii = normPii(snap.pii); src.pii = "snap"; }
      else { pii = localPii(doc.content); src.pii = "heur"; }

      if (r[2].ok) { red = normRed(r[2].v.data); ms.red = r[2].v.ms; src.red = red ? "live" : "none"; }
      else if (snap && snap.redaction) { red = normRed(snap.redaction); src.red = "snap"; }
      else { red = localVerdict(doc, pii); src.red = "heur"; }

      alignRed(red, pii);
      return {
        doc: doc, brm: brm, pii: pii, red: red, src: src, ms: ms,
        at: new Date(), live: (src.brm === "live" || src.pii === "live" || src.red === "live")
      };
    });
  }

  /* ---------- 실행 ---------- */
  function runBatch() {
    if (batch.running) return;
    var selected = batch.docs.filter(function (d) { return d.checked; });
    if (!selected.length) {
      setBatchMode("warn", "처리할 문서를 하나 이상 선택해 주세요");
      return;
    }
    batch.running = true;
    var runBtn = $("batchRun");
    if (runBtn) { runBtn.disabled = true; runBtn.textContent = "실행 중…"; }
    setBatchMode("warn", "라이브 API 병렬 호출 중…");
    progress(true, 0, selected.length, "0 / " + selected.length + "건 · 요청 준비");
    var done = 0;
    var liveCount = 0;

    selected.reduce(function (chain, doc) {
      return chain.then(function () {
        progress(true, done, selected.length, done + " / " + selected.length + "건 · 「" + doc.title + "」 처리 중");
        return processDoc(doc).then(function (res) {
          batch.results[doc.id] = res;
          if (!batch.order.includes(doc.id)) batch.order.push(doc.id);
          if (res.live) liveCount++;
          done++;
          progress(true, done, selected.length, done + " / " + selected.length + "건 완료");
          renderResults();
          return null;
        }, function () {
          done++;
          return null;
        });
      });
    }, Promise.resolve()).then(function () {
      batch.running = false;
      if (runBtn) { runBtn.disabled = false; }
      renderDocs();
      progress(true, selected.length, selected.length, selected.length + " / " + selected.length + "건 완료 · 결과 표 생성");
      if (liveCount === selected.length) setBatchMode("live", "라이브 API " + liveCount + " / " + selected.length + "건");
      else if (liveCount > 0) setBatchMode("warn", "혼합 · 라이브 " + liveCount + " / " + selected.length + "건 (나머지 폴백)");
      else setBatchMode("warn", "오프라인 폴백 · 내장 실측 스냅숏 사용");
      renderResults();
      syncHitlDocs();
    });
  }

  /* ---------- 결과 렌더 ---------- */
  function sourceTag(res) {
    if (res.live) return '<span class="tag mint">LIVE</span>';
    if (res.src.brm === "snap" || res.src.pii === "snap" || res.src.red === "snap") return '<span class="tag amber">스냅숏</span>';
    return '<span class="tag">휴리스틱</span>';
  }

  function pct(v) { return v == null ? "—" : Number(v).toFixed(2); }

  function renderResults() {
    var out = $("batchResults");
    if (!out) return;
    var ids = batch.order.filter(function (id) { return batch.results[id]; });
    if (!ids.length) {
      out.innerHTML = '<div class="btable"><p class="batch-empty">문서 5건을 선택하고 <b>일괄 실행</b>을 누르면, 문서별 BRM 분류 · 개인정보 탐지 · 공개 판정 초안이 이 표에 정리됩니다.</p></div>';
      updateSummary([]);
      setDownloads(false);
      renderDist();
      renderSchedule();
      renderDiscMatrix();
      return;
    }
    var visible = visibleResults();
    if (!visible.length) {
      out.innerHTML = '<div class="btable"><p class="batch-empty">「' + esc(distLabel(dist.dim, dist.key)) + '」 조건에 해당하는 기록물이 지금은 없습니다. <b>분포 요약의 선택을 해제</b>하거나 다시 실행하면 전체 결과를 볼 수 있습니다.</p></div>';  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — esc(distLabel(...))와 정적 문구만
      updateSummary([]);
      setDownloads(false);
      renderDist();
      renderSchedule();
      renderDiscMatrix();
      return;
    }
    var rows = visible.map(function (r) {
      var id = r.doc.id;
      var d = r.doc;
      var brm = r.brm;
      var chips = "";
      if (brm) {
        var p = brm.path;
        var first = p[0] || "—", mid = p.length > 2 ? p[1] : (p[1] || "—");
        var last = p[p.length - 1];
        chips = '<div class="brm-cells">' +
          '<span class="brm-chip"><i>대</i>' + esc(first) + '</span>' +
          '<span class="brm-chip"><i>중</i>' + esc(mid) + '</span>' +
          '<span class="brm-chip son"><i>' + esc(brm.level || "소기능") + '</i>' + esc(last) + '</span></div>' +
          '<small class="brm-meta">' + esc(brm.level || "—") + " · 신뢰도 " + pct(brm.confidence) +
          (brm.keywords.length ? " · 근거 「" + esc(brm.keywords.slice(0, 4).join(", ")) + "」" : "") + "</small>";
      } else {
        chips = '<span class="brm-meta">분류 미제공 — API 연결 후 다시 실행하면 BRM 경로가 채워집니다.</span>';
      }
      var piiCell;
      if (r.pii) {
        piiCell = '<span class="pii-n' + (r.pii.count ? "" : " zero") + '">' + r.pii.count + "건</span>" +
          (r.pii.count ? esc(r.pii.types.map(function (x) { return x.name; }).join(" · ")) : "") +
          "<small>" + (r.pii.count ? "비식별 처리 · 원문 " + esc(r.pii.length || d.content.length) + "자" : "탐지된 개인정보 없음") + "</small>";
      } else { piiCell = '<span class="brm-meta">—</span>'; }
      var vs = verdictState(r);
      var vd = vs.v;
      var vSub = "";
      if (vd) {
        if (vs.confirmed) {
          var g3s = hitl.byDoc[r.doc.id] && hitl.byDoc[r.doc.id].gates.disclosure;
          vSub = "G3 확정" + (r.red && r.red.verdict && r.red.verdict.key !== vd.key ? " · AI 초안 " + r.red.verdict.label : "") +
            (g3s && g3s.reason ? " · " + g3s.reason : "");
        } else {
          vSub = (r.red && r.red.reasoning || "");
        }
      }
      var vCell = vd ? '<span class="verdict ' + vd.key + '">' + esc(vd.label) + (vs.confirmed ? ' <i class="vx">확정</i>' : '') + '</span><small>' +
        esc(vSub.slice(0, 80)) + (vSub.length > 80 ? "…" : "") + "</small>" : '<span class="brm-meta">—</span>';

      return '<div class="brow" role="row" data-row="' + esc(id) + '">' +
        '<span class="b-doc" role="cell" data-label="문서"><b>' + esc(d.title) + '</b><small>' + esc(d.agency || "—") + " · " + esc(d.year || "—") + "년 · " + esc(d.years) + "년 경과</small></span>" +
        '<span class="b-brm" role="cell" data-label="BRM 대 › 중 › 소기능">' + chips + "</span>" +
        '<span class="b-pii" role="cell" data-label="개인정보">' + piiCell + "</span>" +
        '<span class="b-verdict" role="cell" data-label="공개 판정">' + vCell + "</span>" +
        '<span class="b-src" role="cell" data-label="처리">' + sourceTag(r) + "<br>" + (r.ms && r.ms.brm ? esc(((r.ms.brm / 1000).toFixed(1)) + "s") : "—") + "</span>" +
        '<button class="b-toggle" type="button" aria-expanded="false" data-toggle="' + esc(id) + '">근거 · 마스킹 보기 ▾</button>' +
        '<div class="bdetail" hidden id="bd-' + esc(id) + '">' + detailHtml(r) + "</div>" +
        "</div>";
    }).join("");

    out.innerHTML = '<div class="btable" role="table" aria-label="다건 일괄 처리 결과">' +  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — rows의 각 셀은 esc() 처리된 문자열과 숫자만
      (dist.dim ? '<p class="bfilter">필터 <b>' + esc(distLabel(dist.dim, dist.key)) + '</b> · ' + visible.length + ' / ' + ids.length + '건 표시 <button type="button" data-clrfilter="1">해제 ×</button></p>' : "") +
      '<div class="brow bhead" role="row"><span role="columnheader">문서</span><span role="columnheader">BRM 대 › 중 › 소기능</span>' +
      '<span role="columnheader">개인정보</span><span role="columnheader">공개 판정</span><span role="columnheader">처리</span></div>' +
      rows + "</div>";
    updateSummary(visible);
    setDownloads(true);
    bindRowToggles();
    renderBrmPanel();
    renderDist();
    renderSchedule();
    renderDiscMatrix();
  }

  function detailHtml(r) {
    var brm = r.brm, pii = r.pii, red = r.red;
    var alts = "";
    if (brm && brm.alts.length) {
      alts = '<div class="bd-box alts-box"><h5>분류 근거 · 신뢰도 상세</h5>' +
        top3Html({ title: r.doc.title, content: r.doc.content, results: brm.alts, total: brm.total, source: howLabel(r), compact: true }) +
        "</div>";
    }
    var masked = '<div class="bd-box"><h5>마스킹 결과' + (pii && pii.removed ? " · 중복 유형 " + pii.removed + "건 정리" : "") + '</h5><p class="masked-mini">' +
      esc(pii && pii.masked ? pii.masked : "—") + "</p>" +
      (pii && pii.types.length ? '<div style="margin-top:7px">' + pii.types.map(function (x) {
        return '<span class="kw">' + esc(x.name) + " " + esc(x.masked) + "</span>";
      }).join("") + "</div>" : "") + "</div>";
    var reason = '<div class="bd-box"><h5>판정 근거</h5><p>' + esc((red && red.reasoning) || "—") + "</p>" +
      (red && red.legal ? '<p style="margin-top:6px;font-size:10.5px;color:var(--dim)">' + esc(red.legal) + "</p>" : "") + "</div>";

    return masked + reason + alts;
  }

  /* ══════════════════ 분류 근거 · 신뢰도 상세 분석 + Top 3 ══════════════════ */

  /* 보존기간은 단위과제 유형으로 추정한 '제안값'입니다. 확정은 G4(시행령 제26조)에서 사람이 합니다. */
  var RET_RULES = [
    { re: /국무회의|회의록|속기록|지시사항/, label: "영구", why: "주요 회의·지시 기록 유형" },
    { re: /대통령기록/, label: "영구", why: "대통령기록물법 제17조 · 영구 보존" },
    { re: /기록물 관리|기록관리|기록물 정리|이관|기록물관리/, label: "준영구", why: "기관 존속 기간 보존 유형" },
    { re: /매뉴얼|지침|규정|요령|절차|편람/, label: "준영구", why: "개정 전까지 적용되는 지침 유형" },
    { re: /정책|계획|제도|심의|평가|조사|연구|기획/, label: "30년", why: "주요 정책·제도 추진 기록 유형" },
    { re: /민원|인사|채용|징계|급여|수당|지원|보훈|연금|복지/, label: "10년", why: "개인 권리·복지 처리 기록 유형" },
    { re: /계약|회계|예산|지출|결산|조달|물품/, label: "5년", why: "회계·계약 증빙 기록 유형" },
    { re: /홍보|교육|안내|서비스|통계|현황|소식/, label: "5년", why: "참고·홍보 성격 기록 유형" }
  ];
  var RET_DEFAULT = { label: "10년", why: "일반 업무 처리 기록 유형" };

  function retentionFor(name, path) {
    var s = String(name || "") + " " + (Array.isArray(path) ? path.join(" ") : String(path || ""));
    for (var i = 0; i < RET_RULES.length; i++) {
      if (RET_RULES[i].re.test(s)) return { label: RET_RULES[i].label, why: RET_RULES[i].why };
    }
    return { label: RET_DEFAULT.label, why: RET_DEFAULT.why };
  }

  function strHits(text, kw) {
    var t = String(text || ""), k = String(kw || "");
    if (!k) return 0;
    var n = 0, i = 0;
    while (n < 6 && (i = t.indexOf(k, i)) !== -1) { n++; i += k.length; }
    return n;
  }

  /* 가중치 = 제목 등장(최대 2회) × 3 + 본문 등장(최대 3회) × 1. 형태소 변형만 걸린 키워드는 0.5로 둡니다. */
  function kwWeight(title, body, kw) {
    var t = Math.min(strHits(title, kw), 2);
    var b = Math.min(strHits(body, kw), 3);
    return (t * 3 + b) || 0.5;
  }

  function tokensOf(name) {
    var seen = {}, out = [];
    String(name || "").split(/[^0-9A-Za-z가-힣]+/).forEach(function (t) {
      if (t.length >= 2 && !seen[t]) { seen[t] = 1; out.push(t); }
    });
    return out.length ? out : [String(name || "—")];
  }

  function top3Model(src) {
    src = src || {};
    var title = String(src.title || "");
    var body = String(src.content || "");
    var raw = (src.results || []).filter(function (x) { return x && (x.name || x.path); }).slice(0, 3);
    if (!raw.length && src.top && (src.top.brm_name || src.top.brm_path)) {
      raw = [{ rank: 1, name: src.top.brm_name, level: src.top.brm_level, path: src.top.brm_path, confidence: src.top.confidence, keywords: src.top.matched_keywords }];
    }
    var cands = raw.map(function (c, i) {
      var path = Array.isArray(c.path) ? c.path.slice() : String(c.path || "").split(">>").map(function (s) { return s.trim(); }).filter(Boolean);
      var name = c.name || path[path.length - 1] || "—";
      var pool = kwList(c.keywords && c.keywords.length ? c.keywords : (c.matched_keywords || []));
      var kws = [];
      pool.forEach(function (k) { if (k && kws.indexOf(k) === -1) kws.push(k); });
      kws = kws.slice(0, 5);
      if (!kws.length) kws = tokensOf(name).slice(0, 3);
      var ws = kws.map(function (k) { return { k: k, w: kwWeight(title, body, k) }; });
      var sumW = ws.reduce(function (a, x) { return a + x.w; }, 0);
      var conf = c.confidence != null && !isNaN(Number(c.confidence)) ? Number(c.confidence) : null;
      var score = c.score != null && !isNaN(Number(c.score)) ? Number(c.score) : null;
      return {
        rank: c.rank || i + 1, name: name, level: c.level || "", path: path,
        confidence: conf, score: score, kws: ws, sumW: sumW, ret: retentionFor(name, path)
      };
    });
    var maxKw = cands.reduce(function (a, c) {
      return c.kws.reduce(function (m, x) { return Math.max(m, x.w); }, a);
    }, 1);
    return { title: title, cands: cands, maxKw: maxKw, total: src.total != null ? src.total : null, source: src.source || "" };
  }

  function t3Card(c, i, maxKw, base) {
    var conf = c.confidence;
    var bar = conf == null ? 0 : Math.max(2, Math.min(100, Math.round(conf * 100)));
    var delta = i === 0 ? "기준" : (base == null || conf == null ? "—" : (conf >= base ? "+" : "−") + Math.abs(conf - base).toFixed(3));
    var kws = c.kws.map(function (x) {
      var w = Math.max(3, Math.round((x.w / maxKw) * 100));
      return '<div class="t3-krow"><span class="t3-kk">' + esc(x.k) + '</span>' +
        '<span class="t3-ktk"><i style="width:' + w + '%"></i></span>' +
        '<span class="t3-kv">' + x.w.toFixed(1) + '</span></div>';
    }).join("");
    return '<article class="t3-card' + (i === 0 ? " top" : "") + '">' +
      '<div class="t3-ctop"><span class="t3-rank">' + (i + 1) + '순위</span>' +
      (c.level ? '<span class="t3-lv">' + esc(c.level) + '</span>' : "") +
      '<span class="t3-conf' + (conf != null && conf < 0.85 ? " low" : "") + '">' + (conf == null ? "—" : conf.toFixed(3)) + '</span></div>' +
      '<h5 class="t3-name">' + esc(c.name) + '</h5>' +
      '<p class="t3-path" title="' + esc(c.path.join(" › ")) + '">' + esc(c.path.join(" › ")) + '</p>' +
      '<div class="t3-bar" role="img" aria-label="신뢰도 ' + bar + '%"><i style="width:' + bar + '%"></i></div>' +
      '<div class="t3-nums">' +
        '<span><i>신뢰도</i><b>' + (conf == null ? "—" : conf.toFixed(3)) + '</b></span>' +
        '<span><i>매칭 점수</i><b>' + (c.score == null ? "—" : c.score.toFixed(1)) + '</b></span>' +
        '<span><i>1순위 대비</i><b>' + delta + '</b></span>' +
      '</div>' +
      '<div class="t3-kws"><span class="t3-klabel">키워드 가중치 <em>합 ' + c.sumW.toFixed(1) + '</em></span>' + (kws || '<span class="t3-kv">—</span>') + '</div>' +
      '<div class="t3-ret"><b>' + esc(c.ret.label) + '</b><em>' + esc(c.ret.why) + '</em></div>' +
      '</article>';
  }

  function t3Table(m) {
    var rows = m.cands.map(function (c, i) {
      return "<tr><td class=\"c\">" + (i + 1) + "</td><td>" + esc(c.name) + "</td><td>" + esc(c.level || "—") + "</td>" +
        "<td class=\"c\">" + (c.confidence == null ? "—" : c.confidence.toFixed(3)) + "</td>" +
        "<td class=\"c\">" + (c.score == null ? "—" : c.score.toFixed(2)) + "</td>" +
        "<td class=\"c\">" + c.kws.length + "개 · " + c.sumW.toFixed(1) + "</td>" +
        "<td class=\"c\"><b>" + esc(c.ret.label) + "</b></td></tr>";
    }).join("");
    return '<div class="t3-cmpwrap"><table class="t3-cmp"><caption>후보 비교 — 확정 전에 확인할 차이</caption>' +
      "<thead><tr><th>순위</th><th>BRM 단위과제</th><th>수준</th><th>신뢰도</th><th>매칭 점수</th><th>근거 키워드</th><th>보존기간(G4 제안)</th></tr></thead>" +
      "<tbody>" + rows + "</tbody></table></div>";
  }

  /* 받침에 따라 '로/으로'를 고릅니다 (영구로 / 준영구로 / 30년으로). */
  function roParticle(word) {
    var w = String(word || "");
    var c = w.charCodeAt(w.length - 1);
    if (!(c >= 0xAC00 && c <= 0xD7A3)) return "로";
    var jong = (c - 0xAC00) % 28;
    return (jong === 0 || jong === 8) ? "로" : "으로";
  }

  function t3Insight(m) {
    var out = [];
    var a = m.cands[0], b = m.cands[1];
    if (b && a.confidence != null && b.confidence != null) {
      var d = Math.abs(a.confidence - b.confidence);
      if (d === 0) out.push("1·2순위 신뢰도가 같습니다(" + a.confidence.toFixed(3) + ") — 근거 키워드가 겹쳐 있어 G1에서 경로를 직접 확인해야 합니다.");
      else if (d <= 0.05) out.push("1·2순위 신뢰도 차이가 " + d.toFixed(3) + "으로 작습니다 — 근거 키워드가 겹쳐 오분류 가능성이 있으니 G1에서 경로를 직접 확인하세요.");
      else out.push("1순위와 2순위 신뢰도 차이는 " + d.toFixed(3) + "입니다.");
    }
    var labels = [];
    m.cands.forEach(function (c) { if (labels.indexOf(c.ret.label) === -1) labels.push(c.ret.label); });
    if (labels.length > 1) out.push("후보에 따라 보존기간이 " + labels.join(" ↔ ") + "로 갈립니다 — 분류를 바꾸면 G4 보존기간도 함께 바뀌므로 같이 검토해야 합니다.");
    else out.push("상위 " + m.cands.length + "후보의 보존기간 제안이 모두 " + labels[0] + roParticle(labels[0]) + " 같습니다.");
    var best = m.cands.filter(function (c) { return c.sumW === Math.max.apply(null, m.cands.map(function (x) { return x.sumW; })); })[0];
    if (best) out.push("근거 키워드 가중 합이 가장 큰 후보는 " + (m.cands.indexOf(best) + 1) + "순위 「" + best.name + "」(" + best.sumW.toFixed(1) + ")입니다.");
    return out;
  }

  function top3Html(src) {
    var m = top3Model(src);
    var compact = !!(src && src.compact);
    if (!m.cands.length) {
      return '<p class="t3-empty">분류 후보를 불러오지 못했습니다 — API 연결을 확인한 뒤 다시 실행해 주세요.</p>';
    }
    var base = m.cands[0].confidence;
    var cards = m.cands.map(function (c, i) { return t3Card(c, i, m.maxKw, base); }).join("");
    var head = compact ? "" :
      '<div class="t3-head">' +
        '<span class="t3-eyebrow">BRM CLASSIFICATION EVIDENCE</span>' +
        '<h4>분류 근거 · 신뢰도 상세 분석 <span>+ BRM 단위과제 추천 Top 3</span></h4>' +
        '<p class="t3-sub">' + esc(m.title ? "「" + m.title + "」 · " : "") +
          (m.total != null ? "BRM 후보 " + Number(m.total).toLocaleString("en-US") + "건 중 " : "") +
          "상위 " + m.cands.length + "개 단위과제를 키워드 가중치·보존기간과 함께 비교합니다" +
          (m.source ? " · " + esc(m.source) : "") + "</p>" +
      "</div>";
    var body = compact ? "" : t3Table(m);
    var note = compact ? "" :
      '<ul class="t3-note">' + t3Insight(m).map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>";
    var foot = compact ? "" :
      '<p class="t3-foot">키워드 가중치 = 제목 등장(최대 2회) × 3 + 본문 등장(최대 3회) × 1 · 보존기간은 단위과제 유형으로 추정한 <b>G4 제안값</b>이며 확정은 기록물관리 전문가가 합니다(공공기록물법 시행령 제26조·별표 1).</p>';
    return '<div class="t3' + (compact ? " t3-compact" : "") + '">' + head + '<div class="t3-grid">' + cards + "</div>" + body + note + foot + "</div>";
  }

  /* 문서별 분류 근거 패널 (일괄 처리 결과에서 기록물을 골라 봅니다) */
  var brmPanel = { sel: null };

  function renderBrmPanel() {
    var host = $("brmPanel");
    if (!host) return;
    var ids = batch.order.filter(function (id) { return batch.results[id]; });
    if (!ids.length) { host.hidden = true; host.innerHTML = ""; return; }
    if (!brmPanel.sel || ids.indexOf(brmPanel.sel) === -1) brmPanel.sel = ids[0];
    var r = batch.results[brmPanel.sel];
    var chips = ids.map(function (id) {
      var x = batch.results[id];
      return '<button type="button" class="t3-chip' + (id === brmPanel.sel ? " on" : "") + '" data-brmdoc="' + esc(id) +
        '" aria-pressed="' + (id === brmPanel.sel ? "true" : "false") + '">' + esc(x.doc.title) + "</button>";
    }).join("");
    var body = r.brm
      ? top3Html({ title: r.doc.title, content: r.doc.content, results: r.brm.alts, total: r.brm.total, source: howLabel(r) + " 응답" })
      : '<p class="t3-empty">이 기록물은 BRM 분류 결과가 없습니다 — API 연결을 확인한 뒤 일괄 실행을 다시 눌러 주세요.</p>';
    host.hidden = false;
    host.innerHTML = '<div class="t3-chips" role="group" aria-label="분류 근거를 볼 기록물 선택">' + chips + "</div>" + body;  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — chips는 esc(id·title), body는 top3Html(내부 esc) 결과
  }

  function bindRowToggles() {
    $$("[data-toggle]").forEach(function (btn) {
      if (btn.__bound) return;
      btn.__bound = true;
      btn.addEventListener("click", function () {
        var id = btn.dataset.toggle;
        var box = $("bd-" + id);
        if (!box) return;
        var open = box.hidden;
        box.hidden = !open;
        btn.setAttribute("aria-expanded", open ? "true" : "false");
        btn.textContent = open ? "근거 · 마스킹 접기 ▴" : "근거 · 마스킹 보기 ▾";
      });
    });
  }

  function updateSummary(list) {
    var box = $("batchSummary");
    if (!box) return;
    if (!list.length) { box.innerHTML = ""; return; }
    var n = list.length;
    var open = 0, partial = 0, closed = 0, pii = 0, lowConf = 0;
    list.forEach(function (r) {
      var vs = verdictState(r);
      if (vs.v) {
        if (vs.v.key === "open") open++;
        else if (vs.v.key === "partial") partial++;
        else if (vs.v.key === "closed") closed++;
      }
      if (r.pii) pii += r.pii.count;
      if (r.brm && r.brm.confidence != null && r.brm.confidence < 0.85) lowConf++;
    });
    box.innerHTML =  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — 숫자 카운트 6종만 조립
      '<div class="sum"><span>처리 문서</span><b>' + n + "건</b></div>" +
      '<div class="sum"><span>공개</span><b class="open">' + open + "건</b></div>" +
      '<div class="sum"><span>부분공개</span><b class="partial">' + partial + "건</b></div>" +
      '<div class="sum"><span>비공개</span><b class="closed">' + closed + "건</b></div>" +
      '<div class="sum"><span>개인정보 탐지</span><b class="pii">' + pii + "건</b></div>" +
      '<div class="sum"><span>분류 신뢰도&lt;0.85</span><b>' + lowConf + "건</b></div>";
  }

  function setDownloads(on) {
    ["dlCsv", "dlSummary", "dlDoc", "dlChecklist", "dlIcs", "dlBrief", "dlBrief1", "dlHandover", "dlMeeting", "dlPackage"].forEach(function (id) {
      var b = $(id);
      if (b) b.disabled = !on;
    });
  }

  /* ---------- 현재 결과 문서 목록 ---------- */
  function currentResults() {
    return batch.order.filter(function (id) { return batch.results[id]; }).map(function (id) { return batch.results[id]; });
  }

  /* ══════════════════ 판정 분포 요약 바 ══════════════════
     공개 여부(G3)와 보존기간(G4)을 100% 누적 막대로 보여 줍니다.
     HITL에서 G3·G4를 승인하면 그 확정값을, 아직이면 AI 제안값을 씁니다.
     막대 조각·범례를 누르면 그 조건의 기록물만 표·내보내기에 남습니다. */
  var RET_ORDER = ["영구", "준영구", "30년", "10년", "5년", "3년", "1년"];
  var RET_CLS = { "영구": "r0", "준영구": "r1", "30년": "r2", "10년": "r3", "5년": "r4", "3년": "r5", "1년": "r6" };
  var DIST_VERDICTS = [
    { key: "open", label: "공개" },
    { key: "partial", label: "부분공개" },
    { key: "closed", label: "비공개" }
  ];
  var dist = { dim: null, key: null };

  function verdictState(r) {
    var st = hitl.byDoc[r.doc.id];
    var s = st && st.gates.disclosure;
    if (s && s.status === "approved" && VERDICT[s.choice]) return { v: VERDICT[s.choice], confirmed: true };
    return { v: r.red ? r.red.verdict : null, confirmed: false };
  }
  function retentionState(r) {
    var st = hitl.byDoc[r.doc.id];
    var s = st && st.gates.retention;
    if (s && s.status === "approved" && s.choice) return { label: s.choice, confirmed: true };
    return { label: defaultRetention(r), confirmed: false };
  }
  function distCounts(list) {
    var v = { open: 0, partial: 0, closed: 0, none: 0 };
    var ret = {};
    RET_ORDER.forEach(function (k) { ret[k] = 0; });
    var g3 = 0, g4 = 0;
    list.forEach(function (r) {
      var vs = verdictState(r);
      if (vs.v && v[vs.v.key] != null) v[vs.v.key]++; else v.none++;
      if (vs.confirmed) g3++;
      var rs = retentionState(r);
      if (ret[rs.label] == null) ret[rs.label] = 0;
      ret[rs.label]++;
      if (rs.confirmed) g4++;
    });
    return { v: v, ret: ret, g3: g3, g4: g4, n: list.length };
  }

  /* 지금 표에 보이는 기록물 — 필터가 걸리면 내보내기도 같은 범위를 따릅니다. */
  function visibleResults() {
    var list = currentResults();
    if (!dist.dim) return list;
    return list.filter(function (r) {
      if (dist.dim === "verdict") {
        var s = verdictState(r);
        return !!(s.v && s.v.key === dist.key);
      }
      return retentionState(r).label === dist.key;
    });
  }
  function distLabel(dim, key) {
    if (dim === "verdict") {
      var d = DIST_VERDICTS.filter(function (x) { return x.key === key; })[0];
      return d ? d.label : (key === "none" ? "미판정" : key);
    }
    return key;
  }
  function filterLine() {
    if (!dist.dim) return "";
    return distLabel(dist.dim, dist.key) + " (" + visibleResults().length + " / " + currentResults().length + "건)";
  }

  function distSegHtml(dim, key, label, n, total, cls) {
    var pct = total ? (n / total) * 100 : 0;
    var on = dist.dim === dim && dist.key === key;
    var mini = pct < 14, micro = pct < 5;
    var pctTxt = pct >= 10 ? Math.round(pct) + "%" : "";
    var aria = label + " " + n + "건 · " + pct.toFixed(1) + "%" + (on ? " · 선택됨" : " · 눌러서 이 조건만 보기");
    return '<button type="button" class="dist-seg ' + cls + (on ? " on" : "") + (mini ? " mini" : "") + (micro ? " micro" : "") + '"' +
      ' data-dim="' + dim + '" data-key="' + esc(key) + '" aria-pressed="' + (on ? "true" : "false") + '"' +
      ' style="width:' + pct.toFixed(3) + '%" title="' + esc(aria) + '" aria-label="' + esc(aria) + '">' +
      '<span class="seg-l">' + esc(label) + '</span><span class="seg-p">' + pctTxt + '</span></button>';
  }
  function distLegHtml(dim, key, label, n, total, cls) {
    var pct = total ? (n / total) * 100 : 0;
    var on = dist.dim === dim && dist.key === key;
    var zero = n === 0;
    return '<li><button type="button" class="leg-btn' + (on ? " on" : "") + '" data-dim="' + dim + '" data-key="' + esc(key) + '"' +
      (zero ? ' disabled="disabled" aria-disabled="true"' : ' aria-pressed="' + (on ? "true" : "false") + '"') +
      ' title="' + esc(label + " " + n + "건 · " + pct.toFixed(1) + "%") + '" aria-label="' + esc(label + " " + n + "건 · " + pct.toFixed(1) + "%") + '">' +
      '<i class="sw ' + cls + '" aria-hidden="true"></i><span>' + esc(label) + '</span><b>' + n + '건</b><em>' + pct.toFixed(1) + '%</em></button></li>';
  }

  function renderDist() {
    var host = $("batchDist");
    if (!host) return;
    var all = currentResults();
    if (!all.length) { host.hidden = true; return; }
    host.hidden = false;
    var list = visibleResults();
    var total = list.length;
    var c = distCounts(list);

    var tot = $("distTotal");
    if (tot) tot.textContent = total + "건" + (dist.dim ? " / 전체 " + all.length + "건" : "");

    var vbox = $("distVerdict");
    if (vbox) {
      vbox.innerHTML = ((total ? DIST_VERDICTS : []).map(function (d) {  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — distSegHtml(내부 esc(key·label·aria)) 결과만
        return distSegHtml("verdict", d.key, d.label, c.v[d.key], total, d.key);
      }).join("") + (c.v.none ? distSegHtml("verdict", "none", "미판정", c.v.none, total, "none") : "")) ||
        '<span class="dist-none">판정 결과 없음</span>';
    }
    var vleg = $("distVerdictLegend");
    if (vleg) {
      vleg.innerHTML = DIST_VERDICTS.map(function (d) {  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — distLegHtml(내부 esc) 결과만
        return distLegHtml("verdict", d.key, d.label, c.v[d.key], total, d.key);
      }).join("") + (c.v.none ? distLegHtml("verdict", "none", "미판정", c.v.none, total, "none") : "");
    }

    var rbox = $("distRet");
    if (rbox) {
      var keys = RET_ORDER.filter(function (k) { return c.ret[k] > 0; });
      Object.keys(c.ret).forEach(function (k) { if (RET_ORDER.indexOf(k) === -1 && c.ret[k] > 0) keys.push(k); });
      rbox.innerHTML = (total ? keys.map(function (k) {  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — distSegHtml(내부 esc) 결과만
        return distSegHtml("ret", k, k, c.ret[k], total, RET_CLS[k] || "none");
      }).join("") : "") || '<span class="dist-none">보존기간 제안 없음</span>';
    }
    var rleg = $("distRetLegend");
    if (rleg) {
      var allKeys = RET_ORDER.slice();
      Object.keys(c.ret).forEach(function (k) { if (allKeys.indexOf(k) === -1) allKeys.push(k); });
      rleg.innerHTML = allKeys.map(function (k) {  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — distLegHtml(내부 esc) 결과만
        return distLegHtml("ret", k, k, c.ret[k], total, RET_CLS[k] || "none");
      }).join("");
    }

    var vn = $("distVerdictNote");
    if (vn) vn.textContent = "AI 판정 초안" + (c.g3 ? " · G3 확정 " + c.g3 + "건 반영" : "");
    var rn = $("distRetNote");
    if (rn) rn.textContent = "G4 제안값" + (c.g4 ? " · G4 확정 " + c.g4 + "건 반영" : "");

    var info = $("distInfo");
    if (info) {
      info.innerHTML = dist.dim  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — esc(distLabel(...))와 숫자만
        ? '필터 <b>' + esc(distLabel(dist.dim, dist.key)) + '</b> · ' + total + " / " + all.length + "건 표시 · 막대 다시 누르면 해제"
        : "필터 없음 · 전체 " + all.length + "건 · 100% 누적 막대";
    }
    var clr = $("distClear");
    if (clr) clr.hidden = !dist.dim;
  }

  function setDist(dim, key) {
    if (dist.dim === dim && dist.key === key) { dist.dim = null; dist.key = null; }
    else { dist.dim = dim; dist.key = key; }
    renderResults();
  }

  function bindDist() {
    var host = $("batchDist");
    if (!host) return;
    host.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-dim]");
      if (btn && btn.dataset.dim) { setDist(btn.dataset.dim, btn.dataset.key); return; }
      var clr = e.target.closest("#distClear");
      if (clr) { dist.dim = null; dist.key = null; renderResults(); }
    });
  }

  /* ---------- CSV ---------- */
  function csvCell(v) {
    var s = v == null ? "" : String(v);
    return '"' + s.replace(/"/g, '""').replace(/\r?\n/g, " ") + '"';
  }
  function downloadCsv() {
    var list = visibleResults();
    if (!list.length) return;
    saveBlob(new Blob([csvTextOf()], { type: "text/csv;charset=utf-8" }), "nara-ai-batch-" + stamp() + ".csv");
  }

  /* 목록 CSV 본문 — 내려받기와 통합 패키지가 같은 함수를 씁니다(UTF-8 BOM). */
  function csvTextOf() {
    var list = visibleResults();
    var en = document.documentElement.getAttribute("data-lang") === "en";
    var head = en ? ["DocumentID", "Title", "Agency", "Year", "AgeYears", "BRM_top", "BRM_mid", "BRM_unit_task", "BRM_level", "BRM_path", "ClassConfidence",
      "PII_findings", "PII_types", "Masked_text", "Disclosure", "Reasoning", "Legal_basis", "Processing", "Response_ms"]
      : ["문서ID", "제목", "생산기관", "생산연도", "경과연수", "BRM대분류", "BRM중분류", "BRM소기능", "BRM노드수준", "BRM경로", "분류신뢰도",
      "개인정보탐지", "개인정보유형", "마스킹본문", "공개판정", "판정근거", "법적근거", "처리방식", "응답ms"];
    var LV_EN = { "소기능": "unit task", "중기능": "mid-level function", "대기능": "top-level function" };
    var VD_EN = { "open": "Open", "partial": "Partial", "closed": "Closed" };
    var lines = [head.map(csvCell).join(",")];
    list.forEach(function (r) {
      var p = r.brm ? r.brm.path : [];
      lines.push([
        r.doc.id, r.doc.title, r.doc.agency, r.doc.year, r.doc.years,
        p[0] || "", p.length > 2 ? p[1] : "", p[p.length - 1] || "",
        r.brm ? (en ? (LV_EN[r.brm.level] || r.brm.level) : r.brm.level) : "", p.join(" > "), r.brm && r.brm.confidence != null ? r.brm.confidence : "",
        r.pii ? r.pii.count : "", r.pii ? r.pii.types.map(function (x) { return x.name; }).join(" / ") : "",
        r.pii ? r.pii.masked : "", r.red ? (en ? (VD_EN[r.red.verdict.key] || r.red.verdict.label) : r.red.verdict.label) : "", r.red ? r.red.reasoning : "", r.red ? r.red.legal : "",
        r.live ? "live" : (r.src.brm === "snap" || r.src.pii === "snap" || r.src.red === "snap" ? "snapshot" : "heuristic"),
        r.ms && r.ms.brm ? r.ms.brm : ""
      ].map(csvCell).join(","));
    });
    return "\uFEFF" + lines.join("\r\n") + "\r\n";
  }

  /* ══════════════════ 보존기간 · 이관 · 평가 일정표 ══════════════════
     기산일 = 단위과제 기록물의 처리가 완결된 날이 속하는 다음 연도의 1월 1일(시행령 제26조⑤).
     ① 기록관 이관(제32조①): 기산일부터 2년 범위 내 → 이관 기한 = (생산연도+2)년 12월 31일
        (업무관리시스템으로 생산·접수된 전자기록물은 매 1년 단위로 전년도 기록물을 이관)
     ② 영구기록물관리기관 이관(제40조① — 2026.8.25 개정으로 10년→5년): 보존기간 30년 이상
        (영구·준영구 포함)은 기산일부터 5년이 경과한 다음 연도 중 → (생산연도+6)년
     ③ 보존가치 평가·폐기(제53조①②): 보존기간 30년 이하(1·3·5·10·30년)는 보존기간 만료 시,
        준영구·영구는 기산일부터 70년(동종·대량 50년) 경과 후 평가 → 영구 재책정·보류·폐기
     ※ 2027.1.1 시행 개정(제32조)으로 처리과→기록관 이관 기간은 기산일부터 1년으로 단축됩니다. */
  var RET_SPAN = { "영구": Infinity, "준영구": 70, "30년": 30, "10년": 10, "5년": 5, "3년": 3, "1년": 1 };
  var RET_BADGE = { "영구": "r0", "준영구": "r1", "30년": "r2", "10년": "r3", "5년": "r4", "3년": "r5", "1년": "r6" };

  function ymdNum(o) { return o.y * 10000 + o.m * 100 + o.d; }
  function ymdText(o) { return o.y + "-" + pad2(o.m) + "-" + pad2(o.d); }
  function todayKstNum() {
    var p = kstNow();
    return parseInt(p.year, 10) * 10000 + parseInt(p.month, 10) * 100 + parseInt(p.day, 10);
  }
  function daysTo(o, today) {
    return Math.round((Date.UTC(o.y, o.m - 1, o.d) - Date.UTC(Math.floor(today / 10000), Math.floor(today / 100) % 100 - 1, today % 100)) / 86400000);
  }

  /* 문서 1건의 처분 일정 3단계(기록관 이관 · 영구기록물관리기관 이관 · 평가·폐기) */
  function scheduleOf(r) {
    var d = r.doc;
    var y = parseInt(d.year, 10);
    var unknown = isNaN(y);
    var yr = unknown ? parseInt(kstNow().year, 10) : y;
    var rs = retentionState(r);
    var label = rs.label;
    var span = RET_SPAN[label] == null ? 10 : RET_SPAN[label];
    var items = [];

    items.push({
      kind: "intake", name: "기록관 이관", date: { y: yr + 2, m: 12, d: 31 }, law: "제32조①",
      why: "처리과 → 관할 기록관 · 기산일부터 2년 범위 내"
    });
    if (span >= 30) {
      /* 2026.8.25 개정 시행 당시 이미 기산일부터 5년이 경과한 기록물은 종전 10년 규정(부칙 제17조) */
      var legacy = (yr + 6) <= 2026;
      items.push({
        kind: "archive", name: "영구기록물관리기관 이관", date: { y: legacy ? yr + 11 : yr + 6, m: 12, d: 31 }, law: "제40조①",
        why: "보존기간 30년 이상 · " + (legacy ? "기산일부터 10년이 경과한 다음 연도 중(종전 규정 적용)" : "기산일부터 5년이 경과한 다음 연도 중")
      });
    }
    if (span <= 30) {
      items.push({
        kind: "appraise", name: "보존기간 만료 · 평가", date: { y: yr + span, m: 12, d: 31 }, law: "제53조①",
        why: "보존기간 만료 시 보존가치 평가 → 재책정·보류·폐기(보류는 5년마다 재평가)"
      });
    } else {
      items.push({
        kind: "appraise", name: span === 70 ? "보존가치 평가(준영구 70년)" : "보존가치 평가(영구 70년)",
        date: { y: yr + 70, m: 12, d: 31 }, law: "제53조②",
        why: "준영구·영구 · 기산일부터 70년(동종·대량 50년) 경과 후 평가 → 영구 재책정·보류·폐기"
      });
    }
    return {
      doc: d, retention: label, confirmed: rs.confirmed, span: span, unknownYear: unknown,
      base: { y: yr + 1, m: 1, d: 1 }, items: items
    };
  }

  function milestoneState(o, today) {
    if (!o.date) return { k: "none", label: "—", days: null };
    var days = daysTo(o.date, today);
    if (days < 0) return { k: "past", label: "지남", days: days };
    if (days <= 90) return { k: "soon", label: "D-" + days, days: days };
    if (days <= 365) return { k: "year", label: "D-" + days, days: days };
    var yrs = Math.round(days / 365.25);
    return { k: "later", label: yrs + "년 후", days: days };
  }

  function schedCell(o, today) {
    if (!o) return '<span class="s-none">해당 없음</span>';
    if (!o.date) return '<span class="s-none">—</span><small class="s-st st-none">' + esc(o.why) + '</small>';
    var st = milestoneState(o, today);
    return '<b class="s-date">' + ymdText(o.date) + '</b>' +
      '<small class="s-st st-' + st.k + '">' + esc(st.label) + ' · 시행령 ' + esc(o.law) + '</small>';
  }

  function renderSchedule() {
    var host = $("retSchedule");
    if (!host) return;
    var list = visibleResults();
    var all = currentResults();
    if (!list.length) { host.hidden = true; return; }
    host.hidden = false;

    var today = todayKstNum();
    var rows = list.map(function (r) { return scheduleOf(r); });
    var past = 0, soon = 0, year = 0, events = 0, next = null;
    rows.forEach(function (s) {
      s.items.forEach(function (o) {
        if (!o.date) return;
        events++;
        var st = milestoneState(o, today);
        if (st.k === "past") past++;
        else if (st.k === "soon") soon++;
        else if (st.k === "year") year++;
        if (st.days >= 0 && (!next || st.days < next.days)) next = { s: s, o: o, days: st.days };
      });
    });

    var chips = $("schedChips");
    if (chips) {
      chips.innerHTML =  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — 숫자 카운트·ymdText(숫자)·esc(id·name)만
        '<span class="s-chip">처분 일정 <b>' + events + '건</b> · 기록물 ' + rows.length + '건</span>' +
        '<span class="s-chip past">기한 지남 <b>' + past + '건</b></span>' +
        '<span class="s-chip soon">90일 내 <b>' + soon + '건</b></span>' +
        '<span class="s-chip year">1년 내 <b>' + year + '건</b></span>' +
        (next ? '<span class="s-chip next">다음 일정 <b>' + ymdText(next.o.date) + '</b> · ' + esc(next.s.doc.id) + ' ' + esc(next.o.name) + ' (D-' + next.days + ')</span>' : '<span class="s-chip next">앞으로 남은 일정 없음</span>') +
        (dist.dim ? '<span class="s-chip filt">필터 <b>' + esc(distLabel(dist.dim, dist.key)) + '</b> · ' + rows.length + ' / ' + all.length + '건</span>' : '');
    }

    var body = $("schedBody");
    if (body) {
      body.innerHTML =  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — schedCell·esc(d.title·agency·year·retention)로 조립
        '<div class="srow shead" role="row">' +
        '<span role="columnheader">문서</span><span role="columnheader">보존기간</span><span role="columnheader">기산일</span>' +
        '<span role="columnheader">기록관 이관</span><span role="columnheader">영구기록물관리기관</span><span role="columnheader">평가 · 폐기</span></div>' +
        rows.map(function (s) {
          var d = s.doc;
          var byKind = {};
          s.items.forEach(function (o) { byKind[o.kind] = o; });
          return '<div class="srow" role="row" data-sdoc="' + esc(d.id) + '">' +
            '<span class="s-doc" role="cell" data-label="문서"><b>' + esc(d.title) + '</b><small>' + esc(d.agency || "—") + ' · ' +
            (s.unknownYear ? '생산연도 미입력(올해 기준)' : esc(d.year) + '년 생산') + '</small></span>' +
            '<span class="s-ret" role="cell" data-label="보존기간"><b class="s-retb ' + esc(RET_BADGE[s.retention] || "r3") + '">' + esc(s.retention) + '</b>' +
            '<small class="s-st ' + (s.confirmed ? 'st-ok' : 'st-none') + '">' + (s.confirmed ? 'G4 확정' : 'G4 제안값') + '</small></span>' +
            '<span class="s-base" role="cell" data-label="기산일"><b class="s-date">' + ymdText(s.base) + '</b><small class="s-st st-none">제26조⑤</small></span>' +
            '<span role="cell" data-label="기록관 이관">' + schedCell(byKind.intake, today) + '</span>' +
            '<span role="cell" data-label="영구기록물관리기관">' + (byKind.archive ? schedCell(byKind.archive, today) : '<span class="s-none">대상 아님</span><small class="s-st st-none">보존기간 30년 미만</small>') + '</span>' +
            '<span role="cell" data-label="평가 · 폐기">' + schedCell(byKind.appraise, today) + '</span>' +
            '</div>';
        }).join("");
    }
    var tot = $("schedTotal");
    if (tot) tot.textContent = rows.length + "건" + (dist.dim ? " / 전체 " + all.length + "건" : "");
  }

  /* ══════════════════ 정보공개법 제9조 제1항 비공개 사유 × 보존기간 ══════════════════
     비공개·부분공개 판정 건을 8개 비공개 사유와 교차해 보여 줍니다.
     제6호(개인에 관한 사항)는 개인정보 탐지 결과로, 나머지는 제목·본문·판정 근거의
     근거 어휘로 후보를 표시합니다. 사유 특정은 G3 공개 심사에서 사람이 확정합니다. */
  var DISC_GROUNDS = [
    {
      no: 1, name: "법령상 비밀·비공개", short: "법령상 비밀",
      hint: "다른 법률 또는 법률이 위임한 명령에 따라 비밀·비공개로 규정된 정보",
      re: /비밀|대외비|비공개\s*규정|보안업무\s*규정/
    },
    {
      no: 2, name: "국가안전보장·국방·통일·외교", short: "국가안보·외교",
      hint: "국가안전보장·국방·통일·외교관계 등 국가의 중대한 이익을 현저히 해칠 우려",
      re: /국가안보|안전보장|국방|군사기밀|통일|외교|군사\s*작전/
    },
    {
      no: 3, name: "국민 생명·신체·재산 보호", short: "생명·재산 보호",
      hint: "국민의 생명·신체 및 재산의 보호에 현저한 지장을 초래할 우려",
      re: /감염병|방역|테러|인질|구조\s*작전|위기\s*대응\s*계획/
    },
    {
      no: 4, name: "재판·수사·형 집행", short: "재판·수사",
      hint: "진행 중인 재판, 범죄 예방·수사·공소·형 집행·교정에 관한 사항",
      re: /수사|재판|공소|기소|교정|보안처분|압수수색/
    },
    {
      no: 5, name: "감사·규제·입찰계약·의사결정", short: "감사·의사결정",
      hint: "감사·감독·검사·시험·규제·입찰계약·의사결정·내부검토 과정",
      re: /감사|감독|입찰|규제|시험\s*문제|내부\s*검토|의사결정\s*과정|계약\s*심사/
    },
    {
      no: 6, name: "개인에 관한 사항", short: "개인정보",
      hint: "성명·주민등록번호 등 개인에 관한 사항 — 사생활의 비밀·자유 침해 우려",
      pii: true
    },
    {
      no: 7, name: "경영·영업상 비밀", short: "경영·영업 비밀",
      hint: "법인·단체·개인의 경영상·영업상 비밀",
      re: /영업비밀|경영상\s*비밀|기술\s*비밀|제조\s*공정|노하우|원가\s*구조/
    },
    {
      no: 8, name: "부동산 투기·매점매석", short: "투기·매점매석",
      hint: "공개될 경우 부동산 투기·매점매석 등으로 특정인에게 이익·불이익을 줄 우려",
      re: /부동산\s*투기|투기\s*우려|매점매석|사재기/
    }
  ];

  /* 문서의 비공개 사유 후보 — G3 확정 판정이 있으면 확정값 기준 */
  function discGroundsOf(r) {
    var vs = verdictState(r);
    var v = vs.v;
    if (!v || v.key === "open") return { v: v, confirmed: vs.confirmed, grounds: [], status: "open" };
    var text = [r.doc.title, r.doc.content, r.red && r.red.reasoning, r.red && r.red.legal].join(" ");
    var grounds = [];
    DISC_GROUNDS.forEach(function (g) {
      if (g.pii) {
        var pii = r.pii || { count: 0, types: [] };
        if (pii.count) {
          var names = [];
          (pii.types || []).forEach(function (t) { if (names.indexOf(t.name) === -1) names.push(t.name); });
          grounds.push({ g: g, evidence: "개인정보 " + pii.count + "건 탐지 · " + names.join("·"), n: pii.count });
        }
        return;
      }
      var re = new RegExp(g.re.source, "g");
      var hits = [], m;
      while ((m = re.exec(text)) !== null) {
        if (hits.indexOf(m[0]) === -1) hits.push(m[0]);
        if (m.index === re.lastIndex) re.lastIndex++;
        if (hits.length >= 3) break;
      }
      if (hits.length) grounds.push({ g: g, evidence: "근거 어휘 「" + hits.join("·") + "」", n: hits.length });
    });
    return { v: v, confirmed: vs.confirmed, grounds: grounds, status: grounds.length ? "hit" : "none" };
  }

  /* 8사유 × 7보존기간 교차 집계 — 같은 기록물이 여러 사유에 걸리면 사유별로 각각 셉니다. */
  function discCross(list) {
    var out = {
      total: list.length, open: 0, partial: 0, closed: 0, hit: 0, none: [], dup: 0,
      rows: DISC_GROUNDS.map(function (g) { return { g: g, cols: {}, total: 0, docs: [] }; }),
      retTot: {}
    };
    RET_ORDER.forEach(function (k) { out.retTot[k] = 0; });
    list.forEach(function (r) {
      var d = discGroundsOf(r);
      if (d.v) {
        if (d.v.key === "open") out.open++;
        else if (d.v.key === "partial") out.partial++;
        else out.closed++;
      }
      if (d.status === "open") return;
      var ret = retentionState(r).label;
      if (!d.grounds.length) { out.none.push({ r: r, ret: ret }); return; }
      if (d.grounds.length > 1) out.dup++;
      out.hit++;
      out.retTot[ret] = (out.retTot[ret] || 0) + 1;
      d.grounds.forEach(function (x) {
        var row = out.rows[x.g.no - 1];
        row.cols[ret] = (row.cols[ret] || 0) + 1;
        row.total++;
        row.docs.push({ r: r, ret: ret, evidence: x.evidence });
      });
    });
    return out;
  }

  var discSel = { no: 0, ret: "" };

  function discCellCls(n) {
    return n >= 3 ? "n3" : (n === 2 ? "n2" : (n === 1 ? "n1" : "n0"));
  }

  function renderDiscMatrix() {
    var host = $("discMatrix");
    if (!host) return;
    var all = currentResults();
    var list = visibleResults();
    if (!list.length) { host.hidden = true; return; }
    host.hidden = false;
    var c = discCross(list);

    var tot = $("discmTotal");
    if (tot) tot.textContent = list.length + "건" + (dist.dim ? " / 전체 " + all.length + "건" : "");

    var chips = $("discmChips");
    if (chips) {
      chips.innerHTML =  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — 숫자 카운트 c.*와 esc(distLabel(...))만
        '<span class="d-chip">대상 <b>' + c.total + '건</b></span>' +
        '<span class="d-chip open">공개 <b>' + c.open + '건</b></span>' +
        '<span class="d-chip">부분공개 <b>' + c.partial + '건</b></span>' +
        '<span class="d-chip">비공개 <b>' + c.closed + '건</b></span>' +
        '<span class="d-chip hit">제9조 사유 확인 <b>' + c.hit + '건</b></span>' +
        '<span class="d-chip none">사유 미확인 <b>' + c.none.length + '건</b></span>' +
        (c.dup ? '<span class="d-chip">사유 중복 <b>' + c.dup + '건</b></span>' : '') +
        (dist.dim ? '<span class="d-chip">필터 <b>' + esc(distLabel(dist.dim, dist.key)) + '</b></span>' : '');
    }

    /* 데스크톱 — 8행 교차표 */
    var grid = $("discmGrid");
    if (grid) {
      var head = '<span class="dch first" role="columnheader">비공개 사유</span>' +
        RET_ORDER.map(function (k) { return '<span class="dch" role="columnheader">' + esc(k) + '</span>'; }).join("") +
        '<span class="dch" role="columnheader">합계</span>';
      var rows = c.rows.map(function (row) {
        var selRow = discSel.no === row.g.no && !discSel.ret;
        var cells = RET_ORDER.map(function (k) {
          var n = row.cols[k] || 0;
          var on = discSel.no === row.g.no && discSel.ret === k;
          var label = "제" + row.g.no + "호 " + row.g.name + " · 보존기간 " + k + " · " + n + "건";
          return '<button type="button" class="dcc ' + discCellCls(n) + '" data-gno="' + row.g.no + '" data-ret="' + esc(k) + '"' +
            (n ? ' aria-pressed="' + (on ? "true" : "false") + '" aria-label="' + esc(label + (on ? " · 선택됨" : " · 눌러서 근거 보기")) + '"' : ' disabled aria-disabled="true" aria-label="' + esc(label) + '"') +
            '>' + (n || "·") + '</button>';
        }).join("");
        return '<button type="button" class="dcl" data-gno="' + row.g.no + '" aria-pressed="' + (selRow ? "true" : "false") + '" aria-label="' + esc("제" + row.g.no + "호 " + row.g.name + " · 사유 확인 " + row.total + "건 · 눌러서 근거 보기") + '">' +
          '<b><i>제' + row.g.no + '호</i> ' + esc(row.g.name) + '</b>' +
          '<small>' + esc(row.g.hint) + '</small></button>' +
          cells +
          '<span class="dsum">' + row.total + '</span>';
      }).join("");
      grid.innerHTML = head + rows;  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — head·rows 모두 esc() 처리된 셀과 숫자만
    }

    /* 모바일 — 사유별 카드형 (가로 스크롤 없음) */
    var cards = $("discmCards");
    if (cards) {
      cards.innerHTML = c.rows.map(function (row) {  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — esc(row.g.name·k)와 숫자만
        var on = discSel.no === row.g.no;
        var chip = RET_ORDER.filter(function (k) { return (row.cols[k] || 0) > 0; }).map(function (k) {
          return '<span class="dc-chip">' + esc(k) + ' ' + row.cols[k] + '</span>';
        }).join("") || '<span class="dc-chip zero">해당 없음</span>';
        return '<div class="dcard' + (row.total ? " hit" : "") + '">' +
          '<div class="dcard-head"><b><i>제' + row.g.no + '호</i> ' + esc(row.g.name) + '</b><span class="dc-tot">' + row.total + '건</span></div>' +
          (row.total ? '<div class="dcard-chips">' + chip + '</div>' : '') +
          (row.total
            ? '<button type="button" class="dcard-btn" data-gno="' + row.g.no + '" aria-pressed="' + (on ? "true" : "false") + '">근거 보기 · ' + row.total + '건</button>'
            : '<p class="dcard-none">이 사유에 해당하는 기록물 없음</p>') +
          '</div>';
      }).join("");
    }

    renderDiscDetail(c);
  }

  function renderDiscDetail(c) {
    c = c || discCross(visibleResults());
    var box = $("discmDetail");
    if (!box) return;
    if (!discSel.no) { box.innerHTML = ""; return; }
    var row = c.rows[discSel.no - 1];
    if (!row) { box.innerHTML = ""; return; }
    var docs = row.docs.filter(function (x) { return !discSel.ret || x.ret === discSel.ret; });
    var head = '<div class="dd-head"><b>제' + row.g.no + '호 ' + esc(row.g.name) + '</b>' +
      '<span class="dd-n">' + (discSel.ret ? esc(discSel.ret) + ' · ' : '') + docs.length + '건</span>' +
      '<button type="button" class="dd-x" id="discmClose">닫기 ×</button></div>';
    var body = docs.length
      ? '<ul class="dd-list">' + docs.map(function (x) {
        var vs = verdictState(x.r);
        return '<li><b>' + esc(x.r.doc.id) + ' ' + esc(x.r.doc.title) + '</b><em>' + esc(x.ret) + ' · ' + esc(vs.v ? vs.v.label : "—") + '</em>' +
          '<p>' + esc(x.evidence) + '</p></li>';
      }).join("") + '</ul>'
      : '<p class="dd-none">선택한 조건에 해당하는 기록물이 없습니다.</p>';
    var hint = '<p class="dd-none" style="margin-top:7px">사유 후보는 AI 초안입니다. G3 공개 심사에서 사유 특정과 부분공개 범위를 확정해 주세요.</p>';
    box.innerHTML = '<div class="dd-box">' + head + body + hint + '</div>';  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — head·body·hint 모두 esc() 처리된 문자열만
    var close = $("discmClose");
    if (close) close.addEventListener("click", function () {
      discSel.no = 0; discSel.ret = "";
      renderDiscMatrix();
    });
  }

  function bindDiscMatrix() {
    var grid = $("discmGrid");
    var cards = $("discmCards");
    function pick(el) {
      var no = Number(el.dataset.gno);
      var ret = el.dataset.ret || "";
      if (discSel.no === no && discSel.ret === ret) { discSel.no = 0; discSel.ret = ""; }
      else { discSel.no = no; discSel.ret = ret; }
      renderDiscMatrix();
    }
    [grid, cards].forEach(function (host) {
      if (!host) return;
      host.addEventListener("click", function (e) {
        var el = e.target.closest("[data-gno]");
        if (!el || el.disabled) return;
        pick(el);
      });
    });
  }

  /* ── 캘린더(.ics, RFC 5545) — 모든 날짜는 종일 일정(VALUE=DATE) ── */
  function icsEsc(s) {
    return String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  }
  /* 한 줄 75옥텟 제한(RFC 5545 §3.1) — UTF-8 문자를 자르지 않고 접습니다. */
  function icsFold(line) {
    var out = [], cur = "", bytes = 0;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i), code = line.charCodeAt(i);
      var b;
      if (code < 0x80) b = 1;
      else if (code < 0x800) b = 2;
      else if (code >= 0xd800 && code <= 0xdbff) { b = 4; ch = ch + line.charAt(i + 1); i++; }
      else b = 3;
      if (bytes + b > 73) { out.push(cur); cur = " "; bytes = 1; }
      cur += ch; bytes += b;
    }
    out.push(cur);
    return out.join("\r\n");
  }
  function icsDate(o) { return o.y + pad2(o.m) + pad2(o.d); }
  function icsNextDay(o) {
    var t = new Date(Date.UTC(o.y, o.m - 1, o.d + 1));
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
  }
  function icsUtcStamp() {
    var d = new Date();
    return d.getUTCFullYear() + pad2(d.getUTCMonth() + 1) + pad2(d.getUTCDate()) + "T" +
      pad2(d.getUTCHours()) + pad2(d.getUTCMinutes()) + pad2(d.getUTCSeconds()) + "Z";
  }
  function icsUid(id, kind) {
    return "nara-ai-" + String(id).replace(/[^0-9A-Za-z_-]/g, "-") + "-" + kind + "@changgi.github.io";
  }
  var ICS_NAME_EN = {
    intake: "Transfer to records centre",
    archive: "Transfer to permanent archive",
    appraise30: "Retention expiry · appraisal",
    appraise70: "Preservation appraisal (semi-permanent, 70 yrs)",
    appraise70p: "Preservation appraisal (permanent, 70 yrs)"
  };
  function schedKey(o) {
    if (o.kind === "appraise") {
      if (/준영구/.test(o.name)) return "appraise70";
      if (/영구/.test(o.name)) return "appraise70p";
      return "appraise30";
    }
    return o.kind;
  }
  function schedNameEn(o) { return ICS_NAME_EN[schedKey(o)] || o.name; }
  function schedWhyEn(o) {
    if (o.kind === "intake") return "Processing office → records centre · within 2 years of the base date";
    if (o.kind === "archive") return /10년/.test(o.why)
      ? "Retention 30 years or more · in the year after 10 years from the base date (previous rule)"
      : "Retention 30 years or more · in the year after 5 years from the base date";
    if (schedKey(o) === "appraise30") return "Appraise at expiry → reset, hold or dispose (a hold is re-appraised every 5 years)";
    return "Semi-permanent or permanent · appraise 70 years (50 for bulk series) after the base date → reset, hold or dispose";
  }
  function icsBuild(list) {
    var today = todayKstNum();
    var dtstamp = icsUtcStamp();
    var en = document.documentElement.getAttribute("data-lang") === "en";
    var rows = list.map(function (r) { return scheduleOf(r); });
    var lines = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//NARA-AI//Records disposition schedule//" + (en ? "EN" : "KO"),
      "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
      "X-WR-CALNAME:" + icsEsc(en ? "NARA-AI records disposition schedule" : "NARA-AI 기록물 처분 일정"),
      "X-WR-TIMEZONE:Asia/Seoul",
      "X-WR-CALDESC:" + icsEsc(en
        ? "Transfer to the records centre, transfer to the permanent archive and preservation appraisal dates calculated under Enforcement Decree arts. 26(5), 32(1), 40(1) and 53 (NARA-AI prototype · generated in the browser)"
        : "공공기록물법 시행령 제26조⑤·제32조①·제40조①·제53조에 따라 계산한 기록관 이관·영구기록물관리기관 이관·보존가치 평가 일정 (NARA-AI 체험판 · 브라우저 안에서 생성)"),
      "BEGIN:VTIMEZONE", "TZID:Asia/Seoul", "BEGIN:STANDARD",
      "DTSTART:19700101T000000", "TZOFFSETFROM:+0900", "TZOFFSETTO:+0900", "TZNAME:KST",
      "END:STANDARD", "END:VTIMEZONE"
    ];
    var count = 0;
    rows.forEach(function (s) {
      s.items.forEach(function (o) {
        if (!o.date) return;
        count++;
        var st = milestoneState(o, today);
        var tag = en ? (o.kind === "intake" ? "Transfer" : (o.kind === "archive" ? "Archive" : "Appraisal"))
                     : (o.kind === "intake" ? "이관" : (o.kind === "archive" ? "영구이관" : "평가"));
        var retEn = { "영구": "Permanent", "준영구": "Semi-permanent", "30년": "30 years", "10년": "10 years", "5년": "5 years", "3년": "3 years", "1년": "1 year" };
        var desc = (en ? [
          "Record: " + s.doc.id + " " + s.doc.title,
          "Agency: " + (s.doc.agency || "—") + " · Year: " + (s.unknownYear ? "not entered" : s.doc.year),
          "Retention: " + (retEn[s.retention] || s.retention) + (s.confirmed ? " (G4 confirmed)" : " (G4 proposal)"),
          "Base date: " + ymdText(s.base) + " (Enf. Decree art. 26(5): 1 January of the year after production)",
          "Schedule: " + schedNameEn(o) + " — " + schedWhyEn(o),
          "Basis: Public Records Act, Enforcement Decree art. " + o.law.replace(/^제/, ""),
          st.k === "past" ? "※ This deadline has already passed. Confirm whether transfer or appraisal took place." : "※ Planned date; adjusted when G4 is confirmed.",
          "Generated: NARA-AI prototype · in the browser · 0 bytes sent"
        ] : [
          "문서: " + s.doc.id + " " + s.doc.title,
          "생산기관: " + (s.doc.agency || "—") + " · 생산연도: " + (s.unknownYear ? "미입력" : s.doc.year + "년"),
          "보존기간: " + s.retention + (s.confirmed ? " (G4 확정)" : " (G4 제안값)"),
          "기산일: " + ymdText(s.base) + " (시행령 제26조⑤ 생산연도 다음 해 1월 1일)",
          "일정: " + o.name + " — " + o.why,
          "근거: 공공기록물법 시행령 " + o.law,
          st.k === "past" ? "※ 기한이 이미 지난 일정입니다. 이관·평가 이행 여부를 확인하세요." : "※ 예정 일정입니다. 지자체·기관 사정에 따라 G4 확정값으로 조정됩니다.",
          "생성: NARA-AI 체험판 · 브라우저 안에서 생성 · 외부 전송 0건"
        ]).join("\n");
        lines.push("BEGIN:VEVENT");
        lines.push("UID:" + icsUid(s.doc.id, o.kind));
        lines.push("DTSTAMP:" + dtstamp);
        lines.push("DTSTART;VALUE=DATE:" + icsDate(o.date));
        lines.push("DTEND;VALUE=DATE:" + icsDate(icsNextDay(o.date)));
        lines.push("SUMMARY:" + icsEsc((st.k === "past" ? (en ? "[OVERDUE] " : "[기한 경과] ") : "") + "[" + tag + "] " + s.doc.title));
        lines.push("DESCRIPTION:" + icsEsc(desc));
        lines.push("CATEGORIES:" + icsEsc(en ? "Records schedule" : "기록물일정") + "," + icsEsc(tag));
        lines.push("LOCATION:" + icsEsc(s.doc.agency || "NARA-AI"));
        lines.push("TRANSP:TRANSPARENT");
        lines.push("STATUS:CONFIRMED");
        /* 법정 기한은 7일 전에 착수하고 1일 전에 최종 확인할 수 있도록 두 번 알립니다. */
        lines.push("BEGIN:VALARM");
        lines.push("TRIGGER:-P7D");
        lines.push("ACTION:DISPLAY");
        lines.push("DESCRIPTION:" + icsEsc(en ? schedNameEn(o) + " — 7 days before · " + s.doc.title : o.name + " 7일 전 알림 · " + s.doc.title));
        lines.push("END:VALARM");
        lines.push("BEGIN:VALARM");
        lines.push("TRIGGER:-P1D");
        lines.push("ACTION:DISPLAY");
        lines.push("DESCRIPTION:" + icsEsc(en ? schedNameEn(o) + " — 1 day before · " + s.doc.title : o.name + " 1일 전 알림 · " + s.doc.title));
        lines.push("END:VALARM");
        lines.push("END:VEVENT");
      });
    });
    lines.push("END:VCALENDAR");
    return { text: lines.map(icsFold).join("\r\n") + "\r\n", events: count, docs: rows.length };
  }
  function setIcsStatus(msg, kind) {
    var el = $("dlIcsStatus");
    if (!el) return;
    el.textContent = msg;
    el.className = "dl-status" + (kind ? " " + kind : "");
  }
  function downloadIcs() {
    var list = visibleResults();
    if (!list.length) return;
    var f = icsBuild(list);
    saveBlob(new Blob([f.text], { type: "text/calendar;charset=utf-8" }), "NARA-AI-기록물일정-" + kstStamp() + ".ics");
    var kb = (new Blob([f.text]).size / 1024).toFixed(1);
    setIcsStatus("✓ .ics 생성 · 일정 " + f.events + "건 / 기록물 " + f.docs + "건 · 알림 7일·1일 전 · " + kb + "KB · UTF-8(CRLF) · RFC 5545 · 외부 전송 0건", "ok");
  }

  /* ---------- 공문서 보고서(.doc) ---------- */
  /* 작성일시·문서번호는 기기 시간대와 무관하게 KST로 고정합니다. */
  function kstNow() {
    var p = {};
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false
    }).formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
    if (p.hour === "24") p.hour = "00";
    return p;
  }
  function kstStamp() {
    var p = kstNow();
    return p.year + p.month + p.day + "-" + p.hour + p.minute;
  }
  function kstText() {
    var p = kstNow();
    return p.year + "-" + p.month + "-" + p.day + " " + p.hour + ":" + p.minute + " (KST)";
  }
  function kstDate() {
    var p = kstNow();
    return p.year + "년 " + Number(p.month) + "월 " + Number(p.day) + "일";
  }
  function confPct(v) { return v == null ? "—" : (Number(v) * 100).toFixed(1) + "%"; }
  function howLabel(r) {
    if (r.live) return "LIVE API";
    if (r.src && (r.src.brm === "snap" || r.src.pii === "snap" || r.src.red === "snap")) return "스냅숏 (" + SNAP_AT + ")";
    return "휴리스틱";
  }

  function reportStats(list) {
    var s = { n: list.length, open: 0, partial: 0, closed: 0, pii: 0, lowConf: 0, confSum: 0, confN: 0, live: 0, snap: 0, heur: 0, ga: 0, gr: 0, gp: 0 };
    list.forEach(function (r) {
      if (r.red && r.red.verdict) s[r.red.verdict.key]++;
      if (r.pii) s.pii += r.pii.count;
      if (r.brm && r.brm.confidence != null) {
        s.confSum += Number(r.brm.confidence); s.confN++;
        if (Number(r.brm.confidence) < 0.85) s.lowConf++;
      }
      if (r.live) s.live++;
      else if (r.src && (r.src.brm === "snap" || r.src.pii === "snap" || r.src.red === "snap")) s.snap++;
      else s.heur++;
      var st = hitl.byDoc[r.doc.id];
      GATES.forEach(function (g) {
        var gs = st && st.gates[g.id] ? st.gates[g.id].status : "pending";
        if (gs === "approved") s.ga++;
        else if (gs === "revise") s.gr++;
        else s.gp++;
      });
    });
    s.confAvg = s.confN ? s.confSum / s.confN : null;
    s.gates = s.n * 4;
    return s;
  }

  /* 문서별 4대 HITL 게이트의 현재 검토 상태 */
  function gateRow(docId, g) {
    var st = hitl.byDoc[docId];
    var s = st && st.gates[g.id] ? st.gates[g.id] : null;
    var data = gateData(docId);
    var ai = gateSummary(g, data);
    if (!s || s.status === "pending") return { label: "미검토", key: "pending", ai: ai, note: "" };
    if (s.status === "approved") return { label: "승인", key: "approved", ai: ai, note: decisionDetail(g.id, s, data) + (s.reason ? " · " + s.reason : "") };
    return { label: "보완 요청" + (s.reviseCount ? " (" + s.reviseCount + "회차)" : ""), key: "revise", ai: ai, note: s.reason || "" };
  }

  function detailTable(r, i) {
    var p = r.brm ? r.brm.path : [];
    var pii = r.pii || { count: 0, types: [] };
    var red = r.red;
    var gates = GATES.map(function (g) { return g.num + " " + gateRow(r.doc.id, g).label; }).join(" · ");
    return "<table class=detail>" +
      "<tr class=dh><td colspan=2>[" + (i + 1) + "] " + esc(r.doc.title) + "</td></tr>" +
      "<tr><td class=k>생산기관 · 생산연도</td><td>" + esc(r.doc.agency || "—") + " · " + esc(r.doc.year) + "년 생산 (경과 " + esc(r.doc.years) + "년)</td></tr>" +
      "<tr><td class=k>BRM 분류</td><td>" + (p.length ? esc(p.join(" › ")) + ' <span class=s>(' + esc(r.brm.level || "—") + " · 신뢰도 " + confPct(r.brm.confidence) + ")</span>" : "분류 없음") + "</td></tr>" +
      "<tr><td class=k>개인정보 탐지</td><td>" + (pii.count ? pii.count + "건 · " + esc(pii.types.map(function (x) { return x.name + "(" + x.severity + ")"; }).join(", ")) : "0건") + "</td></tr>" +
      "<tr><td class=k>공개 판정</td><td><b>" + esc(red ? red.verdict.label : "—") + "</b>" + (red && red.confidence != null ? ' <span class=s>신뢰도 ' + confPct(red.confidence) + "</span>" : "") +
        "<br>" + esc((red && red.reasoning) || "—") + (red && red.legal ? '<br><span class=s>' + esc(red.legal) + "</span>" : "") + "</td></tr>" +
      "<tr><td class=k>HITL 검토</td><td>" + esc(gates) + "</td></tr>" +
      "<tr><td class=k>처리 방식</td><td>" + esc(howLabel(r)) + "</td></tr>" +
      "</table>";
  }

  function signatureTable(r, i) {
    var rows = GATES.map(function (g) {
      var gr = gateRow(r.doc.id, g);
      return "<tr><td class=c><b>" + g.num + "</b><br>" + esc(g.name) + "</td>" +
        "<td>" + esc(g.law) + "</td>" +
        "<td>" + esc(gr.ai) + "</td>" +
        '<td class="c st-' + gr.key + '"><b>' + esc(gr.label) + "</b>" + (gr.note ? '<br><span class=s>' + esc(gr.note) + "</span>" : "") + "</td>" +
        "<td></td><td></td></tr>";
    }).join("");
    return "<table class=sign>" +
      "<tr class=cap><td colspan=6>[" + (i + 1) + "] " + esc(r.doc.title) + " — HITL 게이트 4단계</td></tr>" +
      "<tr><th>게이트</th><th>법적 근거</th><th>AI 제안</th><th>검토 결과</th><th>의견</th><th>서명</th></tr>" +
      rows + "</table>";
  }

  function docHtml() {
    var list = visibleResults();
    var docNo = "NARA-AI-일괄-" + kstStamp().replace("-", "").slice(0, 8) + "-001";
    var st = reportStats(list);
    var summary =
      "<table class=sumt>" +
      "<tr><td class=k>처리 문서</td><td class=c><b>" + st.n + "건</b></td><td class=k>공개</td><td class=c><b>" + st.open + "건</b></td><td class=k>부분공개</td><td class=c><b>" + st.partial + "건</b></td><td class=k>비공개</td><td class=c><b>" + st.closed + "건</b></td></tr>" +
      "<tr><td class=k>개인정보 탐지</td><td class=c><b>" + st.pii + "건</b></td><td class=k>분류 신뢰도 평균</td><td class=c><b>" + confPct(st.confAvg) + "</b></td><td class=k>신뢰도 0.85 미만</td><td class=c><b>" + st.lowConf + "건</b></td><td class=k>HITL 승인</td><td class=c><b>" + st.ga + " / " + st.gates + " 게이트</b></td></tr>" +
      "<tr><td class=k>처리 방식</td><td colspan=7>LIVE API " + st.live + "건 · 스냅숏 " + st.snap + "건 · 휴리스틱 " + st.heur + "건" +
        (st.gr ? " · 보완 요청 " + st.gr + "건" : "") + (st.gp ? " · 미검토 " + st.gp + "건" : "") + "</td></tr>" +
      "</table>";
    var details = list.map(function (r, i) { return detailTable(r, i); }).join("");
    var signs = list.map(function (r, i) { return signatureTable(r, i); }).join("");
    var attach = list.map(function (r, i) {
      return "<p class=at><b>[" + (i + 1) + "] " + esc(r.doc.title) + "</b><br>" +
        "<span class=s>비식별 본문 ·</span> " + esc(r.pii ? r.pii.masked : r.doc.content) + "</p>";
    }).join("");

    return "<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>" +
      "<head><meta http-equiv='Content-Type' content='text/html; charset=utf-8'>" +
      "<meta name=ProgId content=Word.Document><meta name=Generator content='NARA-AI Prototype'>" +
      "<title>공문서 일괄 판정 결과 보고서</title>" +
      "<!--[if gte mso 9]><xml><o:DocumentProperties><o:Title>공문서 일괄 판정 결과 보고서</o:Title><o:Author>국가기록원 NARA-AI</o:Author></o:DocumentProperties></xml><![endif]-->" +
      "<style>" +
      "@page{size:A4;margin:20mm 18mm 18mm 20mm}" +
      "@page WordSection1{size:210.0mm 297.0mm;margin:20.0mm 18.0mm 18.0mm 20.0mm;mso-page-orientation:portrait}" +
      "div.WordSection1{page:WordSection1}" +
      "body{font-family:'맑은 고딕','Malgun Gothic',sans-serif;font-size:10.5pt;line-height:1.65;color:#111;margin:0}" +
      "table{border-collapse:collapse}" +
      ".org{text-align:center;font-size:17pt;font-weight:700;letter-spacing:6pt;margin:0 0 2mm}" +
      ".rule{border-top:2.5pt solid #1f3864;border-bottom:.6pt solid #1f3864;height:2.5mm;margin-bottom:6mm}" +
      "table.meta{width:100%;border-collapse:collapse;margin-bottom:6mm}" +
      "table.meta td{border:.6pt solid #777;padding:2mm 3mm;font-size:9.5pt;vertical-align:top}" +
      "table.meta td.k{background:#eef2f8;width:20%;font-weight:700}" +
      ".t{text-align:center;font-size:15pt;font-weight:700;margin:4mm 0 5mm}" +
      ".lead{font-size:9.5pt;margin:0 0 1.5mm}" +
      "h4{font-size:10.5pt;margin:6mm 0 2mm;page-break-after:avoid}" +
      "table.sumt{width:100%;border-collapse:collapse;font-size:8.8pt;margin-bottom:2mm}" +
      "table.sumt td{border:.6pt solid #999;padding:1.7mm 2mm;vertical-align:middle}" +
      "table.sumt td.k{background:#eef2f8;font-weight:700;white-space:nowrap}" +
      "table.detail{width:100%;border-collapse:collapse;font-size:8.8pt;margin-bottom:3.5mm;page-break-inside:avoid}" +
      "table.detail td{border:.6pt solid #999;padding:1.6mm 2mm;vertical-align:top}" +
      "table.detail td.k{background:#f3f6fb;width:25%;font-weight:700;white-space:nowrap}" +
      "table.detail tr.dh td{background:#1f3864;color:#fff;font-weight:700;font-size:9.5pt}" +
      "table.sign{width:100%;border-collapse:collapse;font-size:8pt;margin-bottom:4mm;page-break-inside:avoid}" +
      "table.sign th{border:.6pt solid #555;background:#eef2f8;padding:1.6mm 1.4mm;font-weight:700}" +
      "table.sign td{border:.6pt solid #999;padding:1.6mm 1.4mm;vertical-align:top;height:11mm}" +
      "table.sign tr.cap td{background:#f3f6fb;font-weight:700;font-size:9pt;height:auto}" +
      "td.c{text-align:center}" +
      ".s{font-size:7.6pt;color:#555}" +
      ".st-approved b{color:#0b6b4f}" +
      ".st-revise b{color:#a3273a}" +
      ".st-pending b{color:#6b7280}" +
      ".at{font-size:8.8pt;margin:0 0 3mm}" +
      ".warn{font-size:8pt;color:#7a4b00;border:.6pt solid #c39a4a;background:#fdf6e8;padding:2.5mm;margin-top:6mm}" +
      "table.approval{width:60mm;border-collapse:collapse;margin-left:auto;margin-top:6mm;font-size:8.5pt}" +
      "table.approval td{border:.6pt solid #555;padding:2mm;text-align:center;height:14mm;vertical-align:middle}" +
      "table.approval td.h{height:6mm;background:#eef2f8;font-weight:700}" +
      ".signoff{text-align:center;font-size:10pt;margin:2mm 0}" +
      "</style></head><body><div class=WordSection1>" +
      "<p class=org>국가기록원</p><div class=rule></div>" +
      "<table class=meta>" +
      "<tr><td class=k>문서번호</td><td>" + esc(docNo) + "</td><td class=k>작성일시</td><td>" + esc(kstText()) + "</td></tr>" +
      "<tr><td class=k>수신</td><td>기록물관리 전문가</td><td class=k>참조</td><td>기록물정책과</td></tr>" +
      "<tr><td class=k>제목</td><td colspan=3>공문서 일괄 판정 결과 보고서 (BRM 분류 · 개인정보 비식별 · 공개여부 판정 · HITL 검토)</td></tr>" +
      (filterLine() ? "<tr><td class=k>필터</td><td colspan=3>" + esc(filterLine()) + " — 분포 요약에서 고른 조건의 기록물만 담았습니다.</td></tr>" : "") +
      "</table>" +
      "<p class=t>공문서 일괄 판정 결과</p>" +
      "<p class=lead>1. 관련 : NARA-AI 기록관리 지능화 파이프라인 운영 지침</p>" +
      "<p class=lead>2. 위와 같이 " + st.n + "건의 공문서를 일괄 판정하고, 판정 요약과 항목별 상세, HITL 검토 현황을 아래와 같이 보고합니다.</p>" +
      "<h4>가. 판정 요약</h4>" + summary +
      "<h4>나. 항목별 상세</h4>" + details +
      "<h4>다. HITL 검토 서명란</h4>" +
      "<p class=lead>4대 HITL 게이트(G1 분류 확정 · G2 개인정보 비식별 · G3 공개여부 확정 · G4 보존기간 확정)의 AI 제안과 검토 결과입니다. 미검토 항목은 서명 전에 검토해 주세요.</p>" + signs +
      "<p class=lead>3. 붙임 : 문서별 비식별 본문</p>" +
      "<h4>붙임 · 문서별 비식별 본문</h4>" + attach +
      "<div class=warn>본 문서는 NARA-AI 프로토타입의 시연 결과로 생성되었습니다. BRM 분류·개인정보 탐지·공개 판정은 AI의 초안이며, 최종 결정은 기록물관리 전문가의 HITL 승인을 거쳐야 합니다. (공공기록물법 제19조 · 제35조)</div>" +
      "<p class=signoff style='margin-top:10mm'>" + esc(kstDate()) + "</p>" +
      "<p class=signoff>국가기록원장</p>" +
      "<table class=approval><tr><td class=h>담당</td><td class=h>검토</td><td class=h>승인</td></tr><tr><td></td><td></td><td></td></tr></table>" +
      "<p style='font-size:8pt;color:#555;margin-top:6mm'>끝.</p>" +
      "</div></body></html>";
  }

  /* 파일은 문자열 조립만으로 만들고, 바이트 단위로 BOM·UTF-8·깨진 문자를 확인합니다. */
  function buildDocBytes(html) {
    var text = "\uFEFF" + html;
    var bytes = new TextEncoder().encode(text);
    var bom = bytes.length > 2 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF;
    var bad = (text.match(/\uFFFD/g) || []).length;
    var rt = null;
    try { rt = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(3)); } catch (e) { rt = null; }
    return { text: text, bytes: bytes, bom: bom, bad: bad, utf8: rt === text.slice(1) };
  }
  function buildDocFile() { return buildDocBytes(docHtml()); }
  function docFileName() { return "NARA-AI-공문서보고서-" + kstStamp() + ".doc"; }
  function setDocStatus(msg, kind) {
    var el = $("dlDocStatus");
    if (!el) return;
    el.textContent = msg;
    el.className = "dl-status" + (kind ? " " + kind : "");
  }
  function downloadDoc() {
    var list = visibleResults();
    if (!list.length) return;
    var f = buildDocFile();
    saveBlob(new Blob([f.bytes], { type: "application/msword;charset=utf-8" }), docFileName());
    var kb = (f.bytes.length / 1024).toFixed(1);
    setDocStatus("✓ 로컬 생성(외부 전송 0건) · " + kb + "KB · UTF-8 BOM " + (f.bom ? "확인" : "없음") +
      " · 깨진 문자 " + f.bad + "건 · UTF-8 " + (f.utf8 ? "검증 통과" : "검증 실패"),
      f.bom && !f.bad && f.utf8 ? "ok" : "warn");
  }

  /* ══════════════════ 다건 일괄 판정 종합 검토 보고서(.doc) ══════════════════
     BRM Top 3 분류 결과 · 개인정보 탐지 현황 · 공개여부 판정 · HITL 4게이트 검토 상태를
     공개여부·보존기간 분포와 함께 한 문서에 모은 A4 공문서형 보고서입니다.
     문자열을 조립해 Blob으로만 만들고 외부로 보내지 않습니다. */

  function piiTypeText(pii) {
    if (!pii || !pii.count) return "0건";
    var by = {}, order = [];
    pii.types.forEach(function (t) {
      var k = t.name + "(" + (t.severity || "-") + ")";
      if (!by[k]) { by[k] = 0; order.push(k); }
      by[k]++;
    });
    return pii.count + "건 — " + order.map(function (k) { return k + " " + by[k]; }).join(", ");
  }

  function brmTop3Table(list) {
    var head = "<table class=dt><thead><tr><th style='width:6%'>순위</th><th style='width:37%'>BRM 단위과제 (분류 경로)</th>" +
      "<th style='width:8%'>수준</th><th style='width:9%'>신뢰도</th><th style='width:27%'>근거 키워드</th><th style='width:13%'>보존기간(G4 제안)</th></tr></thead><tbody>";
    var body = list.map(function (r, i) {
      var m = top3Model({ title: r.doc.title, content: r.doc.content, results: r.brm ? r.brm.alts : [], total: r.brm ? r.brm.total : null });
      var hdr = "<tr class=dh><td colspan=6>[" + (i + 1) + "] " + esc(r.doc.title) +
        " <span class=sht>" + esc(r.doc.agency || "—") + " · " + esc(r.doc.year) + "년 생산 · " +
        (r.brm ? "분류 신뢰도 " + confPct(r.brm.confidence) + " · 후보 " + (r.brm.total != null ? Number(r.brm.total).toLocaleString("en-US") + "건 중 " : "") + "상위 " + m.cands.length + "개" : "분류 결과 없음") +
        "</span></td></tr>";
      var rows = m.cands.length ? m.cands.map(function (c, j) {
        return "<tr><td class=c>" + (j + 1) + "</td>" +
          "<td><b>" + esc(c.name) + "</b><br><span class=s>" + esc(c.path.join(" › ") || "—") + "</span></td>" +
          "<td class=c>" + esc(c.level || "—") + "</td>" +
          "<td class=c>" + (c.confidence == null ? "—" : c.confidence.toFixed(3)) + "</td>" +
          "<td>" + esc(c.kws.map(function (x) { return x.k; }).join(", ") || "—") + "</td>" +
          "<td class=c>" + esc(c.ret.label) + "</td></tr>";
      }).join("") : "<tr><td class=c>—</td><td colspan=5><span class=s>이 기록물은 BRM 분류 결과가 없습니다 — API 연결 후 다시 실행해 주세요.</span></td></tr>";
      return hdr + rows;
    }).join("");
    return head + body + "</tbody></table>";
  }

  function piiTable(list) {
    var head = "<table class=dt><thead><tr><th style='width:5%'>연번</th><th style='width:19%'>기록물</th>" +
      "<th style='width:16%'>탐지 결과</th><th style='width:30%'>비식별 본문 (마스킹)</th><th style='width:10%'>잔여 형식</th><th style='width:10%'>처리 방식</th><th style='width:10%'>G2 검토</th></tr></thead><tbody>";
    var body = list.map(function (r, i) {
      var pii = r.pii || { count: 0, types: [], masked: "" };
      var res = residualPii(pii.masked);
      var g2 = gateRow(r.doc.id, GATES[1]);
      return "<tr><td class=c>" + (i + 1) + "</td>" +
        "<td><b>" + esc(r.doc.title) + "</b></td>" +
        "<td>" + esc(piiTypeText(pii)) + "<br><span class=s>원문 " + esc(pii.length || r.doc.content.length) + "자 → 비식별 " + esc((pii.masked || "").length) + "자</span></td>" +
        "<td><span class=mk>" + esc(pii.masked || r.doc.content || "—") + "</span></td>" +
        '<td class="c vt-' + (res.length ? "warn" : "ok") + '">' + (res.length ? "<b>" + esc(res.join(" · ")) + " " + res.length + "건</b>" : "0건") + "</td>" +
        "<td class=c>" + esc(howLabel(r)) + "</td>" +
        '<td class="c st-' + g2.key + '"><b>' + esc(g2.label) + "</b></td></tr>";
    }).join("");
    return head + body + "</tbody></table>";
  }

  function verdictTable(list) {
    var head = "<table class=dt><thead><tr><th style='width:5%'>연번</th><th style='width:20%'>기록물</th>" +
      "<th style='width:9%'>AI 판정</th><th style='width:8%'>신뢰도</th><th style='width:11%'>G3 검토</th><th style='width:27%'>판정 근거</th><th style='width:20%'>법적 근거</th></tr></thead><tbody>";
    var body = list.map(function (r, i) {
      var vs = verdictState(r);
      var g3 = gateRow(r.doc.id, GATES[2]);
      var v = vs.v;
      return "<tr><td class=c>" + (i + 1) + "</td>" +
        "<td><b>" + esc(r.doc.title) + "</b><br><span class=s>" + esc(r.doc.years) + "년 경과</span></td>" +
        '<td class="c vd-' + (v ? v.key : "none") + '"><b>' + esc(v ? v.label : "—") + "</b>" + (vs.confirmed ? '<br><span class=s>확정</span>' : "") + "</td>" +
        "<td class=c>" + (r.red && r.red.confidence != null ? confPct(r.red.confidence) : "—") + "</td>" +
        '<td class="c st-' + g3.key + '"><b>' + esc(g3.label) + "</b></td>" +
        "<td>" + esc((r.red && r.red.reasoning) || "—") + "</td>" +
        "<td><span class=s>" + esc((r.red && r.red.legal) || "—") + "</span></td></tr>";
    }).join("");
    return head + body + "</tbody></table>";
  }

  function gateMatrixTable(list) {
    var head = "<table class=dt><thead><tr><th style='width:5%'>연번</th><th style='width:31%'>기록물</th>" +
      "<th style='width:11%'>G1 분류</th><th style='width:11%'>G2 비식별</th><th style='width:11%'>G3 공개</th><th style='width:11%'>G4 보존</th><th style='width:20%'>이관 판정</th></tr></thead><tbody>";
    var body = list.map(function (r, i) {
      var cells = GATES.map(function (g) {
        var gr = gateRow(r.doc.id, g);
        return '<td class="c st-' + gr.key + '"><b>' + esc(gr.label) + "</b></td>";
      }).join("");
      var tv = transferVerdict(r);
      return "<tr><td class=c>" + (i + 1) + "</td><td><b>" + esc(r.doc.title) + "</b></td>" + cells +
        '<td class="c vt-' + tv.key + '"><b>' + esc(tv.label) + "</b></td></tr>";
    }).join("");
    var tot = GATES.map(function (g) {
      var c = gateCount(list, g.id);
      return "<td class=c>승인 " + c.approved + " · 보완 " + c.revise + " · 미검토 " + c.pending + "</td>";
    }).join("");
    return head + body + "<tr class=tot><td class=c colspan=2>게이트별 집계</td>" + tot + "<td></td></tr></tbody></table>";
  }

  function gateDetailTable(r, i) {
    var rows = GATES.map(function (g) {
      var gr = gateRow(r.doc.id, g);
      return "<tr><td class=c><b>" + g.num + "</b></td>" +
        "<td><b>" + esc(g.name) + "</b><br><span class=s>" + esc(g.law) + "</span></td>" +
        "<td>" + esc(gr.ai) + "</td>" +
        '<td class="c st-' + gr.key + '"><b>' + esc(gr.label) + "</b></td>" +
        "<td>" + esc(gr.note || "—") + "</td><td></td></tr>";
    }).join("");
    return "<table class=gd>" +
      "<tr class=dh><td colspan=6>[" + (i + 1) + "] " + esc(r.doc.title) + " <span class=sht>" + esc(r.doc.agency || "—") + " · " + esc(r.doc.year) + "년 생산</span></td></tr>" +
      "<tr><th style='width:7%'>게이트</th><th style='width:27%'>명칭 · 법적 근거</th><th style='width:26%'>AI 제안</th><th style='width:11%'>검토 결과</th><th style='width:21%'>결정 내용 · 사유</th><th style='width:8%'>서명</th></tr>" +
      rows + "</table>";
  }

  function bandRow(cats, total, colors) {
    var cells = cats.filter(function (c) { return c.n > 0 && total > 0; }).map(function (c) {
      var pct = (c.n / total) * 100;
      var bg = colors[c.key] || "#e5e7eb";
      var txt = pct >= 9 ? esc(c.label) + " " + c.n + "건 · " + pct.toFixed(1) + "%" : (pct >= 4 ? Math.round(pct) + "%" : "");
      return '<td width="' + pct.toFixed(2) + '%" bgcolor="' + bg + '" style="background:' + bg + '">' + txt + "</td>";
    }).join("");
    if (!cells) return "<p class=s>분포를 그릴 기록물이 없습니다.</p>";
    return "<table class=band><tr>" + cells + "</tr></table>";
  }

  function distTable(c) {
    function rows(cats, counts, total) {
      return cats.map(function (x) {
        var n = counts[x.key] || 0;
        return "<tr><td>" + esc(x.label) + "</td><td class=c>" + n + "</td><td class=c>" + (total ? ((n / total) * 100).toFixed(1) : "0.0") + "%</td></tr>";
      });
    }
    var v = rows(DIST_VERDICTS, c.v, c.n);
    var r = rows(RET_ORDER.map(function (k) { return { key: k, label: k }; }), c.ret, c.n);
    v[0] = v[0].replace("<tr>", "<tr class=grp><td rowspan=" + v.length + "><b>공개여부</b><br><span class=s>G3 확정 " + c.g3 + "건 반영 · 미판정 " + c.v.none + "건</span></td>");
    r[0] = r[0].replace("<tr>", "<tr class=grp><td rowspan=" + r.length + "><b>보존기간</b><br><span class=s>G4 확정 " + c.g4 + "건 반영</span></td>");
    return "<table class=distt><thead><tr><th style='width:24%'>구분</th><th style='width:42%'>항목</th><th style='width:17%'>건수</th><th style='width:17%'>비율</th></tr></thead><tbody>" +
      v.join("") + r.join("") + "</tbody></table>";
  }

  var ORDINALS = ["가", "나", "다", "라", "마", "바", "사", "아", "자", "차"];

  function findings(list) {
    var out = [];
    var n = list.length;
    var c = distCounts(list);
    var st = reportStats(list);
    var full = list.filter(function (r) {
      return GATES.every(function (g) { return hitlStatusOf(r.doc.id, g.id) === "approved"; });
    });
    var revise = [];
    list.forEach(function (r) {
      var stt0 = hitl.byDoc[r.doc.id];
      GATES.forEach(function (g) {
        var s = hitlStatusOf(r.doc.id, g.id);
        if (s === "revise") {
          var stt = stt0 && stt0.gates[g.id];
          revise.push(r.doc.title + " " + g.num + (stt && stt.reason ? "(" + stt.reason + ")" : ""));
        }
      });
    });
    out.push("대상 " + n + "건 중 G1~G4 게이트를 모두 승인한 기록물은 " + full.length + "건, 이관 가능 판정은 " + list.map(transferVerdict).filter(function (v) { return v.key === "ok"; }).length + "건입니다.");
    out.push(revise.length ? "보완 요청이 남은 게이트 " + revise.length + "개 — " + revise.slice(0, 4).join(", ") + (revise.length > 4 ? " 외" : "") + ". 보완 후 재검토가 필요합니다." : "보완 요청된 게이트는 없습니다.");
    out.push("미검토 게이트 " + st.gp + "개 (G1 " + gateCount(list, "classify").pending + " · G2 " + gateCount(list, "pii").pending + " · G3 " + gateCount(list, "disclosure").pending + " · G4 " + gateCount(list, "retention").pending + ") — 서명 전에 검토해야 합니다.");
    var resid = list.filter(function (r) { return residualPii(r.pii && r.pii.masked).length; });
    out.push("개인정보 탐지 " + st.pii + "건 · 비식별 후 잔여 정형 형식 " + resid.length + "건" + (resid.length ? " (" + resid.map(function (r) { return r.doc.title; }).slice(0, 3).join(", ") + ")" : "") + "입니다.");
    var low = list.filter(function (r) { return r.brm && r.brm.confidence != null && Number(r.brm.confidence) < 0.85; });
    out.push("BRM 분류 신뢰도 평균 " + confPct(st.confAvg) + " · 0.85 미만 " + low.length + "건" + (low.length ? " (" + low.map(function (r) { return r.doc.title; }).slice(0, 3).join(", ") + ") — G1에서 경로와 2·3순위를 함께 확인하십시오" : "") + ".");
    var vTxt = DIST_VERDICTS.map(function (d) { return d.label + " " + c.v[d.key]; }).join(" · ");
    var rTxt = RET_ORDER.filter(function (k) { return c.ret[k] > 0; }).map(function (k) { return k + " " + c.ret[k]; }).join(" · ") || "제안 없음";
    out.push("분포 — 공개여부: " + vTxt + (c.v.none ? " · 미판정 " + c.v.none : "") + " / 보존기간: " + rTxt + "입니다.");
    if (st.snap || st.heur) out.push("처리 — LIVE API " + st.live + "건 · 스냅숏 " + st.snap + "건 · 휴리스틱 " + st.heur + "건입니다. 스냅숏·휴리스틱 결과는 시연용 폴백이므로, 운영 판단 전에 API 연결 후 재실행해 주십시오.");
    else out.push("처리 — " + st.live + "건 모두 LIVE API 응답으로 산출되었습니다.");
    return out;
  }

  function summaryDocHtml() {
    var list = visibleResults();
    var n = list.length;
    var docNo = "NARA-AI-종합-" + kstStamp().replace("-", "").slice(0, 8) + "-001";
    var st = reportStats(list);
    var c = distCounts(list);
    var VBG = { open: "#b7efdd", partial: "#ffe4b5", closed: "#ffcfd5", none: "#e5e7eb" };
    var RBG = { "영구": "#c9d6ee", "준영구": "#d7e4f5", "30년": "#e2eef8", "10년": "#e8f4e3", "5년": "#f2f4d9", "3년": "#fde7cd", "1년": "#ece9f2" };
    var vCat = DIST_VERDICTS.map(function (d) { return { key: d.key, label: d.label, n: c.v[d.key] }; });
    if (c.v.none) vCat.push({ key: "none", label: "미판정", n: c.v.none });
    var rCat = RET_ORDER.map(function (k) { return { key: k, label: k, n: c.ret[k] || 0 }; });

    var summary = "<table class=sumt>" +
      "<tr><td class=k>처리 문서</td><td class=c><b>" + n + "건</b></td><td class=k>공개</td><td class=c><b>" + c.v.open + "건</b></td><td class=k>부분공개</td><td class=c><b>" + c.v.partial + "건</b></td><td class=k>비공개</td><td class=c><b>" + c.v.closed + "건</b></td></tr>" +
      "<tr><td class=k>개인정보 탐지</td><td class=c><b>" + st.pii + "건</b></td><td class=k>분류 신뢰도 평균</td><td class=c><b>" + confPct(st.confAvg) + "</b></td><td class=k>신뢰도 0.85 미만</td><td class=c><b>" + st.lowConf + "건</b></td><td class=k>HITL 승인</td><td class=c><b>" + st.ga + " / " + st.gates + "</b></td></tr>" +
      "<tr><td class=k>HITL 보완 · 미검토</td><td class=c><b>" + st.gr + " · " + st.gp + "</b></td><td class=k>처리 방식</td><td colspan=5>LIVE " + st.live + "건 · 스냅숏 " + st.snap + "건 · 휴리스틱 " + st.heur + "건</td></tr>" +
      (filterLine() ? "<tr><td class=k>필터</td><td colspan=7>" + esc(filterLine()) + " — 분포 요약에서 고른 조건의 기록물만 담았습니다.</td></tr>" : "") +
      "</table>";

    var bandV = bandRow(vCat, n, VBG);
    var bandR = bandRow(rCat, n, RBG);

    var details = list.map(function (r, i) { return gateDetailTable(r, i); }).join("");
    var attach = list.map(function (r, i) {
      var vs = verdictState(r), rs = retentionState(r);
      return "<p class=at><b>[" + (i + 1) + "] " + esc(r.doc.title) + "</b> · " + esc(r.doc.agency || "—") + " · " + esc(r.doc.year) + "년 생산 · " +
        "BRM " + esc(r.brm ? r.brm.path.join(" › ") : "미분류") + " · 공개여부 " + esc(vs.v ? vs.v.label : "—") + " · 보존기간 " + esc(rs.label) + " · " + esc(gateMarks(r)) + "</p>";
    }).join("");
    var find = findings(list).map(function (t, i) { return "<p class=lead>" + (ORDINALS[i] || (i + 1) + ".") + ". " + esc(t) + "</p>"; }).join("");

    return "<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>" +
      "<head><meta http-equiv='Content-Type' content='text/html; charset=utf-8'>" +
      "<meta name=ProgId content=Word.Document><meta name=Generator content='NARA-AI Prototype'>" +
      "<title>다건 일괄 판정 종합 검토 보고서</title>" +
      "<!--[if gte mso 9]><xml><o:DocumentProperties><o:Title>다건 일괄 판정 종합 검토 보고서</o:Title><o:Author>국가기록원 NARA-AI</o:Author></o:DocumentProperties></xml><![endif]-->" +
      "<style>" +
      "@page{size:A4;margin:20mm 18mm 18mm 20mm}" +
      "@page WordSection1{size:210.0mm 297.0mm;margin:20.0mm 18.0mm 18.0mm 20.0mm;mso-page-orientation:portrait}" +
      "div.WordSection1{page:WordSection1}" +
      "body{font-family:'맑은 고딕','Malgun Gothic',sans-serif;font-size:10.5pt;line-height:1.65;color:#111;margin:0}" +
      "table{border-collapse:collapse}" +
      ".org{text-align:center;font-size:17pt;font-weight:700;letter-spacing:6pt;margin:0 0 2mm}" +
      ".rule{border-top:2.5pt solid #1f3864;border-bottom:.6pt solid #1f3864;height:2.5mm;margin-bottom:6mm}" +
      "table.meta{width:100%;border-collapse:collapse;margin-bottom:6mm}" +
      "table.meta td{border:.6pt solid #777;padding:2mm 3mm;font-size:9.5pt;vertical-align:top}" +
      "table.meta td.k{background:#eef2f8;width:16%;font-weight:700}" +
      ".t{text-align:center;font-size:15pt;font-weight:700;margin:4mm 0 5mm}" +
      ".lead{font-size:9.5pt;margin:0 0 1.4mm;line-height:1.6}" +
      "h4{font-size:10.5pt;margin:6mm 0 2mm}" +
      ".cap{font-size:8pt;color:#555;margin:0 0 1.2mm;font-family:'맑은 고딕',sans-serif}" +
      "table.sumt{width:100%;border-collapse:collapse;font-size:8.8pt;margin-bottom:2mm}" +
      "table.sumt td{border:.6pt solid #999;padding:1.7mm 2mm;vertical-align:middle}" +
      "table.sumt td.k{background:#eef2f8;font-weight:700;white-space:nowrap}" +
      "table.band{width:100%;border-collapse:collapse;margin:0 0 2mm;table-layout:fixed}" +
      "table.band td{height:6.5mm;font-size:7.4pt;padding:.9mm;vertical-align:middle;text-align:center;border:.4pt solid #fff;overflow:hidden}" +
      "table.distt{width:100%;border-collapse:collapse;font-size:8pt;margin:0 0 3mm;table-layout:fixed}" +
      "table.distt th{border:.6pt solid #555;background:#eef2f8;padding:1.4mm;font-weight:700}" +
      "table.distt td{border:.6pt solid #999;padding:1.2mm 1.8mm;vertical-align:middle}" +
      "table.distt tr.grp td{background:#f7f9fc}" +
      "table.dt{width:100%;border-collapse:collapse;font-size:8pt;margin:0 0 3mm;table-layout:fixed;page-break-inside:auto}" +
      "table.dt th{border:.6pt solid #555;background:#eef2f8;padding:1.4mm 1.2mm;font-weight:700;font-size:7.8pt;text-align:center}" +
      "table.dt td{border:.6pt solid #999;padding:1.3mm 1.4mm;vertical-align:top;word-break:break-all}" +
      "table.dt tr{page-break-inside:avoid}" +
      "table.dt tr.dh td{background:#1f3864;color:#fff;font-weight:700;font-size:8.6pt}" +
      "table.dt tr.dh td .sht{color:#d7e2f3;font-weight:400;font-size:7.4pt}" +
      "table.dt tr.tot td{background:#f1f4f9;font-size:7.4pt}" +
      "table.gd{width:100%;border-collapse:collapse;font-size:8pt;margin:0 0 3mm;table-layout:fixed;page-break-inside:avoid}" +
      "table.gd th{border:.6pt solid #555;background:#eef2f8;padding:1.4mm 1.2mm;font-weight:700;font-size:7.8pt}" +
      "table.gd td{border:.6pt solid #999;padding:1.3mm 1.4mm;vertical-align:top;height:8mm;word-break:break-all}" +
      "table.gd tr.dh td{background:#1f3864;color:#fff;font-weight:700;font-size:8.6pt;height:auto}" +
      "table.gd tr.dh td .sht{color:#d7e2f3;font-weight:400;font-size:7.4pt}" +
      "td.c{text-align:center}" +
      ".s{font-size:7.4pt;color:#555}" +
      ".mk{font-family:'D2Coding','Consolas',monospace;font-size:7pt;color:#333}" +
      ".st-approved b{color:#0b6b4f}" +
      ".st-revise b{color:#a3273a}" +
      ".st-pending b{color:#6b7280}" +
      ".vt-ok b{color:#0b6b4f}" +
      ".vt-warn b{color:#a3273a}" +
      ".vt-hold b{color:#6b7280}" +
      ".vd-open b{color:#0b6b4f}" +
      ".vd-partial b{color:#8a5a00}" +
      ".vd-closed b{color:#a3273a}" +
      ".at{font-size:8.4pt;margin:0 0 1.6mm}" +
      ".warn{font-size:8pt;color:#7a4b00;border:.6pt solid #c39a4a;background:#fdf6e8;padding:2.5mm;margin-top:6mm}" +
      "table.approval{width:60mm;border-collapse:collapse;margin-left:auto;margin-top:6mm;font-size:8.5pt}" +
      "table.approval td{border:.6pt solid #555;padding:2mm;text-align:center;height:14mm;vertical-align:middle}" +
      "table.approval td.h{height:6mm;background:#eef2f8;font-weight:700}" +
      ".signoff{text-align:center;font-size:10pt;margin:2mm 0}" +
      "</style></head><body><div class=WordSection1>" +
      "<p class=org>국가기록원</p><div class=rule></div>" +
      "<table class=meta>" +
      "<tr><td class=k>문서번호</td><td>" + esc(docNo) + "</td><td class=k>작성일시</td><td>" + esc(kstText()) + "</td></tr>" +
      "<tr><td class=k>수신</td><td>기록물관리 전문가</td><td class=k>참조</td><td>기록물정책과</td></tr>" +
      "<tr><td class=k>제목</td><td colspan=3>다건 일괄 판정 종합 검토 보고서 (BRM Top 3 분류 · 개인정보 탐지 · 공개여부 판정 · HITL 4게이트)</td></tr>" +
      "<tr><td class=k>대상</td><td colspan=3>" + n + "건 · 판정 분포(공개여부·보존기간)와 4대 HITL 게이트 검토 상태를 함께 정리</td></tr>" +
      "</table>" +
      "<p class=t>다건 일괄 판정 종합 검토 보고서</p>" +
      "<p class=lead>1. 관련 : 공공기록물법 제19조(기록물의 관리 등) · 제35조(공개) · 시행령 제25조(기록관리기준표) · 제26조(보존기간)</p>" +
      "<p class=lead>2. 위와 같이 " + n + "건의 공문서를 일괄 판정한 결과를 BRM 분류 후보·개인정보 탐지·공개여부 판정·HITL 게이트 순으로 종합 보고합니다." + (filterLine() ? " (분포 필터 적용: " + esc(filterLine()) + ")" : "") + "</p>" +
      "<h4>가. 종합 요약</h4>" + summary +
      "<h4>나. 판정 분포</h4>" +
      "<p class=cap>표 1. 공개여부 100% 누적 막대 (" + n + "건 기준)</p>" + bandV +
      "<p class=cap>표 2. 보존기간 100% 누적 막대 (" + n + "건 기준 · G4 제안값, 확정 시 확정값)</p>" + bandR +
      "<p class=cap>표 3. 항목별 건수·비율</p>" + distTable(c) +
      "<h4>다. 문서별 BRM Top 3 분류 결과</h4>" + brmTop3Table(list) +
      "<h4>라. 개인정보 탐지·비식별 현황</h4>" + piiTable(list) +
      "<h4>마. 공개여부 판정</h4>" + verdictTable(list) +
      "<h4>바. HITL 4대 게이트 검토 상태</h4>" +
      "<p class=cap>표 4. 게이트별 검토 현황 (○ 승인 · △ 보완 요청 · － 미검토)</p>" + gateMatrixTable(list) +
      "<p class=cap>표 5. 문서별 게이트 검토 기록</p>" + details +
      "<h4>사. 종합 검토 의견</h4>" + find +
      "<p class=lead>3. 붙임 : 문서별 판정 요약</p>" + attach +
      "<div class=warn>본 보고서는 NARA-AI 프로토타입의 시연 결과로 생성되었습니다. BRM 분류·개인정보 탐지·공개 판정은 AI의 초안이며, 최종 결정은 기록물관리 전문가의 HITL 승인을 거쳐야 합니다. 스냅숏·휴리스틱으로 표시된 항목은 API 연결 전 실측 스냅숏 또는 로컬 규칙으로 산출한 값입니다. (공공기록물법 제19조 · 제35조)</div>" +
      "<p class=signoff style='margin-top:10mm'>" + esc(kstDate()) + "</p>" +
      "<p class=signoff>국가기록원장</p>" +
      "<table class=approval><tr><td class=h>담당</td><td class=h>검토</td><td class=h>승인</td></tr><tr><td></td><td></td><td></td></tr></table>" +
      "<p style='font-size:8pt;color:#555;margin-top:6mm'>끝.</p>" +
      "</div></body></html>";
  }

  function summaryDocFileName() { return "NARA-AI-종합검토보고서-" + kstStamp() + ".doc"; }
  function setSummaryStatus(msg, kind) {
    var el = $("dlSummaryStatus");
    if (!el) return;
    el.textContent = msg;
    el.className = "dl-status" + (kind ? " " + kind : "");
  }
  function downloadSummary() {
    var list = visibleResults();
    if (!list.length) return;
    var f = buildDocBytes(summaryDocHtml());
    saveBlob(new Blob([f.bytes], { type: "application/msword;charset=utf-8" }), summaryDocFileName());
    var kb = (f.bytes.length / 1024).toFixed(1);
    setSummaryStatus("✓ 로컬 생성(외부 전송 0건) · " + kb + "KB · UTF-8 BOM " + (f.bom ? "확인" : "없음") +
      " · 깨진 문자 " + f.bad + "건 · UTF-8 " + (f.utf8 ? "검증 통과" : "검증 실패"),
      f.bom && !f.bad && f.utf8 ? "ok" : "warn");
  }

  /* ══════════════════ 기록물 이관 사전 점검 체크리스트(.doc) ══════════════════ */

  /* 비식별 본문에 정형 개인정보 형식이 남아 있는지 검사합니다. */
  function residualPii(text) {
    var t = String(text || "");
    var hits = [];
    if (/\d{6}\s*-\s*\d{7}/.test(t)) hits.push("주민등록번호");
    if (/01\d[-.\s]?\d{3,4}[-.\s]?\d{4}/.test(t)) hits.push("휴대전화");
    if (/[0-9A-Za-z._%+-]+@[0-9A-Za-z.-]+\.[A-Za-z]{2,}/.test(t)) hits.push("이메일");
    if (/\d{2,3}-\d{2,6}-\d{2,6}/.test(t)) hits.push("계좌번호");
    return hits;
  }

  function hitlStatusOf(docId, gid) {
    var st = hitl.byDoc[docId];
    var s = st && st.gates[gid];
    return s ? s.status : "pending";
  }

  function gateCount(list, gid) {
    var c = { approved: 0, revise: 0, pending: 0 };
    list.forEach(function (r) {
      var s = hitlStatusOf(r.doc.id, gid);
      if (c[s] == null) s = "pending";
      c[s]++;
    });
    return c;
  }

  function gateVerdict(c, n) {
    if (n && c.approved === n) return { key: "ok", label: "통과" };
    if (c.revise) return { key: "warn", label: "보완 필요" };
    return { key: "hold", label: "미검토" };
  }

  function transferVerdict(r) {
    var gates = GATES.map(function (g) { return hitlStatusOf(r.doc.id, g.id); });
    var ok = gates.filter(function (s) { return s === "approved"; }).length;
    var rv = gates.filter(function (s) { return s === "revise"; }).length;
    if (ok === gates.length) return { key: "ok", label: "이관 가능" };
    if (rv) return { key: "warn", label: "보완 후 이관" };
    return { key: "hold", label: "보류 (미검토 " + (gates.length - ok) + ")" };
  }

  function gateMarks(r) {
    return GATES.map(function (g) {
      var s = hitlStatusOf(r.doc.id, g.id);
      var m = s === "approved" ? "○" : (s === "revise" ? "△" : "－");
      return g.num + m;
    }).join(" ");
  }

  function checklistRows(list) {
    var n = list.length;
    var g1 = gateCount(list, "classify"), g2 = gateCount(list, "pii"),
        g3 = gateCount(list, "disclosure"), g4 = gateCount(list, "retention");
    var withBrm = list.filter(function (r) { return r.brm; });
    var lowConf = withBrm.filter(function (r) { return r.brm.confidence != null && Number(r.brm.confidence) < 0.85; });
    var covered = list.filter(function (r) { return r.brm && r.brm.alts && r.brm.alts.length >= 3; });
    var piiTotal = list.reduce(function (a, r) { return a + (r.pii ? r.pii.count : 0); }, 0);
    var resid = list.filter(function (r) { return residualPii(r.pii && r.pii.masked).length; });
    var metaMiss = list.filter(function (r) { return !r.doc.title || !r.doc.agency || !r.doc.year || !r.brm; });
    var liveN = list.filter(function (r) { return r.live; }).length;
    var snapN = list.filter(function (r) { return !r.live && r.src && (r.src.brm === "snap" || r.src.pii === "snap" || r.src.red === "snap"); }).length;
    var vOpen = { open: 0, partial: 0, closed: 0 };
    list.forEach(function (r) { if (r.red && r.red.verdict) vOpen[r.red.verdict.key]++; });
    var rets = {};
    list.forEach(function (r) {
      var k = r.brm ? retentionFor(r.brm.name, r.brm.path).label : "미정";
      rets[k] = (rets[k] || 0) + 1;
    });
    var retTxt = Object.keys(rets).map(function (k) { return k + " " + rets[k] + "건"; }).join(" · ");

    var rows = [];
    rows.push({
      item: "BRM 단위과제 분류 확정", law: "공공기록물법 제19조 · 시행령 제25조",
      how: "HITL G1 승인 기록",
      auto: "G1 승인 " + g1.approved + "/" + n + " · 보완 " + g1.revise + " · 미검토 " + g1.pending,
      verdict: gateVerdict(g1, n), manual: false
    });
    rows.push({
      item: "분류 신뢰도 0.85 이상 확보", law: "내부 품질 게이트 (BRM F1 ≥ 0.92)",
      how: "분류 API 신뢰도 자동 집계",
      auto: "평균 " + confPct(reportStats(list).confAvg) + " · 0.85 미만 " + lowConf.length + "건",
      verdict: lowConf.length ? { key: "warn", label: "보완 필요" } : { key: "ok", label: "통과" }, manual: false
    });
    rows.push({
      item: "상위 3후보 비교 검토", law: "공공기록물법 제19조 (분류의 적정성)",
      how: "화면 「분류 근거 · Top 3」 패널",
      auto: "3후보 확보 " + covered.length + "/" + n + " · G1 승인 " + g1.approved + "/" + n,
      verdict: (covered.length === n && g1.approved === n) ? { key: "ok", label: "통과" } : (g1.approved ? { key: "warn", label: "보완 필요" } : { key: "hold", label: "미검토" }),
      manual: false
    });
    rows.push({
      item: "개인정보 탐지·비식별 완료", law: "공공기록물법 제35조 · 개인정보보호법 제21조",
      how: "PII 탐지 API + HITL G2 승인",
      auto: "탐지 " + piiTotal + "건 · G2 승인 " + g2.approved + "/" + n + " · 보완 " + g2.revise,
      verdict: gateVerdict(g2, n), manual: false
    });
    rows.push({
      item: "비식별 결과 잔여 개인정보 0건", law: "개인정보보호법 제21조 (파기·안전조치)",
      how: "마스킹 본문 패턴 재검사",
      auto: resid.length ? "잔여 형식 " + resid.length + "건 (" + resid.map(function (r) { return r.doc.title; }).slice(0, 2).join(", ") + ")" : "잔여 형식 0건 / " + n + "건",
      verdict: resid.length ? { key: "warn", label: "보완 필요" } : { key: "ok", label: "통과" }, manual: false
    });
    rows.push({
      item: "공개 여부 확정 (이관 전 재분류)", law: "공공기록물법 제35조",
      how: "공개 판정 API + HITL G3 승인",
      auto: "공개 " + vOpen.open + " · 부분공개 " + vOpen.partial + " · 비공개 " + vOpen.closed + " · G3 승인 " + g3.approved + "/" + n,
      verdict: gateVerdict(g3, n), manual: false
    });
    rows.push({
      item: "보존기간 확정", law: "공공기록물법 시행령 제26조 · 별표 1",
      how: "AI 제안 → HITL G4 승인",
      auto: "제안 " + retTxt + " · G4 승인 " + g4.approved + "/" + n,
      verdict: gateVerdict(g4, n), manual: false
    });
    rows.push({
      item: "메타데이터 필수항목 완비", law: "공공기록물법 시행령 제25조 (기록관리기준표)",
      how: "제목·생산기관·생산연도·BRM경로 자동 확인",
      auto: metaMiss.length ? "누락 " + metaMiss.length + "건" : "4개 항목 " + n + "/" + n + "건 완비",
      verdict: metaMiss.length ? { key: "warn", label: "보완 필요" } : { key: "ok", label: "통과" }, manual: false
    });
    rows.push({
      item: "이관목록·보존상자 편철 확인", law: "공공기록물법 시행령 제32조제5항",
      how: "담당자 육안 확인 (화면 밖)",
      auto: "대상 " + n + "건 · 목록 제출 여부 미입력",
      verdict: { key: "hold", label: "현장 확인" }, manual: true
    });
    rows.push({
      item: "진본·무결성 검수 및 감사추적", law: "공공기록물법 시행령 제32조제4항",
      how: "처리 이력 자동 기록 + 서명 확인",
      auto: "처리 기록 " + n + "/" + n + "건 (LIVE " + liveN + " · 스냅숏 " + snapN + " · 휴리스틱 " + (n - liveN - snapN) + ")",
      verdict: { key: "hold", label: "서명 확인" }, manual: true
    });
    return { rows: rows, gates: [g1, g2, g3, g4], piiTotal: piiTotal, vOpen: vOpen, lowConf: lowConf.length, retTxt: retTxt };
  }

  function checklistHtml() {
    var list = visibleResults();
    var n = list.length;
    var docNo = "NARA-AI-점검-" + kstStamp().replace("-", "").slice(0, 8) + "-001";
    var ck = checklistRows(list);
    var okN = ck.rows.filter(function (r) { return r.verdict.key === "ok"; }).length;
    var warnN = ck.rows.filter(function (r) { return r.verdict.key === "warn"; }).length;
    var holdN = ck.rows.filter(function (r) { return r.verdict.key === "hold"; }).length;
    var manualN = ck.rows.filter(function (r) { return r.manual; }).length;
    var verdicts = list.map(transferVerdict);
    var pass = verdicts.filter(function (v) { return v.key === "ok"; }).length;
    var fix = verdicts.filter(function (v) { return v.key === "warn"; }).length;
    var stop = verdicts.filter(function (v) { return v.key === "hold"; }).length;

    var summary = "<table class=sumt>" +
      "<tr><td class=k>점검 항목</td><td class=c><b>" + ck.rows.length + "개</b></td><td class=k>통과</td><td class=c><b>" + okN + "개</b></td>" +
      "<td class=k>보완 필요</td><td class=c><b>" + warnN + "개</b></td><td class=k>미검토·현장확인</td><td class=c><b>" + holdN + "개</b></td></tr>" +
      "<tr><td class=k>대상 기록물</td><td class=c><b>" + n + "건</b></td><td class=k>이관 가능</td><td class=c><b>" + pass + "건</b></td>" +
      "<td class=k>보완 후 이관</td><td class=c><b>" + fix + "건</b></td><td class=k>보류</td><td class=c><b>" + stop + "건</b></td></tr>" +
      "<tr><td class=k>자동 점검</td><td colspan=7>자동 산출 " + (ck.rows.length - manualN) + "개 항목 · 담당자 확인 " + manualN + "개 항목 · 개인정보 탐지 " + ck.piiTotal + "건 · 보존기간 제안 " + esc(ck.retTxt) + "</td></tr>" +
      "</table>";

    var rowsHtml = ck.rows.map(function (r, i) {
      return "<tr><td class=c>" + (i + 1) + "</td>" +
        "<td><b>" + esc(r.item) + "</b></td>" +
        "<td>" + esc(r.law) + "</td>" +
        "<td>" + esc(r.how) + "</td>" +
        "<td>" + esc(r.auto) + "</td>" +
        '<td class="c vt-' + r.verdict.key + '"><b>' + esc(r.verdict.label) + "</b></td>" +
        '<td class="c">' + (r.manual ? "☐" : "자동") + "</td></tr>";
    }).join("");

    var ckTable = "<table class=ck>" +
      "<thead><tr><th style='width:5%'>번호</th><th style='width:22%'>점검 항목</th><th style='width:18%'>법적 근거</th>" +
      "<th style='width:13%'>확인 방법</th><th style='width:29%'>점검 결과 (자동 산출)</th><th style='width:8%'>판정</th><th style='width:5%'>확인</th></tr></thead>" +
      "<tbody>" + rowsHtml + "</tbody></table>";

    var docRows = list.map(function (r, i) {
      var v = verdicts[i];
      var brm = r.brm;
      return "<tr>" +
        "<td class=c>" + (i + 1) + "</td>" +
        "<td><b>" + esc(r.doc.title) + "</b><br><span class=s>" + esc(r.doc.agency || "—") + " · " + esc(r.doc.year) + "년 생산</span></td>" +
        "<td>" + (brm ? esc(brm.name) + '<br><span class=s>' + esc(brm.level || "—") + " · 신뢰도 " + confPct(brm.confidence) + "</span>" : "<span class=s>분류 없음</span>") + "</td>" +
        "<td class=c>" + (r.pii ? r.pii.count + "건" : "—") + "</td>" +
        "<td class=c>" + esc(r.red ? r.red.verdict.label : "—") + "</td>" +
        '<td class="c">' + esc(gateMarks(r)) + "</td>" +
        '<td class="c vt-' + v.key + '"><b>' + esc(v.label) + "</b></td></tr>";
    }).join("");

    var docTable = "<table class=ck>" +
      "<thead><tr><th style='width:5%'>연번</th><th style='width:26%'>문서</th><th style='width:26%'>BRM 단위과제</th>" +
      "<th style='width:7%'>개인정보</th><th style='width:8%'>공개 판정</th><th style='width:16%'>G1 · G2 · G3 · G4</th><th style='width:12%'>이관 판정</th></tr></thead>" +
      "<tbody>" + docRows + "</tbody></table>";

    var finalLine =
      "<p class=lead>가. 이관 가능 <b>" + pass + "건</b> — 4개 HITL 게이트 승인과 개인정보 잔여 0건을 확인했습니다.</p>" +
      "<p class=lead>나. 보완 후 이관 <b>" + fix + "건</b> — 보완 요청된 게이트를 다시 검토한 뒤 이관해 주세요.</p>" +
      "<p class=lead>다. 보류 <b>" + stop + "건</b> — 게이트 미검토 항목이 남아 있어 이관 전에 승인이 필요합니다.</p>" +
      (stop || fix ? "<p class=lead>※ 「이관 가능」이 아닌 기록물은 이관목록에 확정 등재하지 않고, 게이트 승인 후 재점검합니다.</p>" : "");

    var attach = list.map(function (r, i) {
      return "<p class=at><b>[" + (i + 1) + "] " + esc(r.doc.title) + "</b> · " + esc(r.doc.agency || "—") + " · " + esc(r.doc.year) + "년 생산 · BRM " +
        esc(r.brm ? r.brm.path.join(" › ") : "미분류") + "</p>";
    }).join("");

    var signs = GATES.map(function (g) {
      var c = gateCount(list, g.id);
      return "<tr><td class=c><b>" + g.num + "</b><br>" + esc(g.name) + "</td>" +
        "<td>" + esc(g.law) + "</td>" +
        "<td class=c>승인 " + c.approved + " · 보완 " + c.revise + " · 미검토 " + c.pending + "</td>" +
        '<td class="c vt-' + gateVerdict(c, n).key + '"><b>' + esc(gateVerdict(c, n).label) + "</b></td>" +
        "<td></td><td></td></tr>";
    }).join("");

    var signTable = "<table class=sign>" +
      "<thead><tr><th style='width:17%'>게이트</th><th style='width:24%'>법적 근거</th><th style='width:24%'>검토 현황</th><th style='width:13%'>판정</th><th style='width:11%'>의견</th><th style='width:11%'>서명</th></tr></thead>" +
      signs + "</table>";

    return "<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>" +
      "<head><meta http-equiv='Content-Type' content='text/html; charset=utf-8'>" +
      "<meta name=ProgId content=Word.Document><meta name=Generator content='NARA-AI Prototype'>" +
      "<title>기록물 이관 사전 점검 체크리스트</title>" +
      "<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->" +
      "<!--[if gte mso 9]><xml><o:DocumentProperties><o:Title>기록물 이관 사전 점검 체크리스트</o:Title><o:Author>국가기록원 NARA-AI</o:Author></o:DocumentProperties></xml><![endif]-->" +
      "<style>" +
      "@page{size:A4;margin:20mm 18mm 18mm 20mm}" +
      "@page WordSection1{size:210.0mm 297.0mm;margin:20.0mm 18.0mm 18.0mm 20.0mm;mso-page-orientation:portrait}" +
      "div.WordSection1{page:WordSection1}" +
      "body{font-family:'맑은 고딕','Malgun Gothic',sans-serif;font-size:10.5pt;line-height:1.65;color:#111;margin:0}" +
      "table{border-collapse:collapse}" +
      ".org{text-align:center;font-size:17pt;font-weight:700;letter-spacing:6pt;margin:0 0 2mm}" +
      ".rule{border-top:2.5pt solid #1f3864;border-bottom:.6pt solid #1f3864;height:2.5mm;margin-bottom:6mm}" +
      "table.meta{width:100%;border-collapse:collapse;margin-bottom:6mm}" +
      "table.meta td{border:.6pt solid #777;padding:2mm 3mm;font-size:9.5pt;vertical-align:top}" +
      "table.meta td.k{background:#eef2f8;width:20%;font-weight:700}" +
      ".t{text-align:center;font-size:15pt;font-weight:700;margin:4mm 0 5mm}" +
      ".lead{font-size:9.5pt;margin:0 0 1.5mm}" +
      "h4{font-size:10.5pt;margin:6mm 0 2mm}" +
      "table.sumt{width:100%;border-collapse:collapse;font-size:8.8pt;margin-bottom:2mm}" +
      "table.sumt td{border:.6pt solid #999;padding:1.7mm 2mm;vertical-align:middle}" +
      "table.sumt td.k{background:#eef2f8;font-weight:700;white-space:nowrap}" +
      "table.ck{width:100%;border-collapse:collapse;font-size:8pt;margin:0 0 4mm;table-layout:fixed}" +
      "table.ck th{border:.6pt solid #555;background:#eef2f8;padding:1.5mm 1.4mm;font-weight:700;font-size:8pt;text-align:center}" +
      "table.ck td{border:.6pt solid #999;padding:1.5mm 1.4mm;vertical-align:top;word-break:break-all}" +
      "table.ck tr{page-break-inside:avoid}" +
      "table.sign{width:100%;border-collapse:collapse;font-size:8.4pt;margin-bottom:4mm;page-break-inside:avoid}" +
      "table.sign th{border:.6pt solid #555;background:#eef2f8;padding:1.6mm 1.4mm;font-weight:700}" +
      "table.sign td{border:.6pt solid #999;padding:1.6mm 1.4mm;vertical-align:top;height:11mm}" +
      "td.c{text-align:center}" +
      ".s{font-size:7.6pt;color:#555}" +
      ".vt-ok b{color:#0b6b4f}" +
      ".vt-warn b{color:#a3273a}" +
      ".vt-hold b{color:#6b7280}" +
      ".at{font-size:8.4pt;margin:0 0 2mm}" +
      ".warn{font-size:8pt;color:#7a4b00;border:.6pt solid #c39a4a;background:#fdf6e8;padding:2.5mm;margin-top:6mm}" +
      "table.approval{width:60mm;border-collapse:collapse;margin-left:auto;margin-top:6mm;font-size:8.5pt}" +
      "table.approval td{border:.6pt solid #555;padding:2mm;text-align:center;height:14mm;vertical-align:middle}" +
      "table.approval td.h{height:6mm;background:#eef2f8;font-weight:700}" +
      ".signoff{text-align:center;font-size:10pt;margin:2mm 0}" +
      "</style></head><body><div class=WordSection1>" +
      "<p class=org>국가기록원</p><div class=rule></div>" +
      "<table class=meta>" +
      "<tr><td class=k>문서번호</td><td>" + esc(docNo) + "</td><td class=k>작성일시</td><td>" + esc(kstText()) + "</td></tr>" +
      "<tr><td class=k>수신</td><td>기록물관리 전문가</td><td class=k>참조</td><td>기록물정책과</td></tr>" +
      "<tr><td class=k>제목</td><td colspan=3>기록물 이관 사전 점검 체크리스트 (일괄 처리 " + n + "건)</td></tr>" +
      "<tr><td class=k>대상</td><td colspan=3>" + n + "건 · BRM 분류 후보와 4대 HITL 게이트(G1 분류 확정 · G2 개인정보 비식별 · G3 공개여부 확정 · G4 보존기간 확정) 검토 상태 포함</td></tr>" +
      (filterLine() ? "<tr><td class=k>필터</td><td colspan=3>" + esc(filterLine()) + " — 분포 요약에서 고른 조건의 기록물만 담았습니다.</td></tr>" : "") +
      "</table>" +
      "<p class=t>기록물 이관 사전 점검 체크리스트</p>" +
      "<p class=lead>1. 관련 : 공공기록물법 제19조(기록물의 관리 등) · 시행령 제32조(기록물의 이관) · 시행령 제26조(보존기간)</p>" +
      "<p class=lead>2. 위와 같이 " + n + "건의 기록물을 이관하기 전에 점검하고, 자동 점검 결과와 담당자 확인 사항을 아래와 같이 정리하였습니다.</p>" +
      "<h4>가. 점검 요약</h4>" + summary +
      "<h4>나. 공통 점검 항목</h4>" + ckTable +
      "<h4>다. 기록물별 점검 결과</h4>" + docTable +
      "<h4>라. 종합 판정</h4>" + finalLine +
      "<h4>마. 게이트별 검토 현황 및 서명</h4>" + signTable +
      "<p class=lead>3. 붙임 : 점검 대상 기록물 목록</p>" + attach +
      "<div class=warn>본 체크리스트는 NARA-AI 프로토타입의 시연 결과로 생성되었습니다. 자동 점검은 BRM 분류·개인정보 탐지·공개 판정 API 응답과 화면의 HITL 승인 상태를 그대로 옮긴 것이며, 기록물의 최종 이관 결정과 서명은 기록물관리 전문가가 합니다. (공공기록물법 제19조 · 제35조, 시행령 제26조 · 제32조)</div>" +
      "<p class=signoff style='margin-top:10mm'>" + esc(kstDate()) + "</p>" +
      "<p class=signoff>국가기록원장</p>" +
      "<table class=approval><tr><td class=h>담당</td><td class=h>검토</td><td class=h>승인</td></tr><tr><td></td><td></td><td></td></tr></table>" +
      "<p style='font-size:8pt;color:#555;margin-top:6mm'>끝.</p>" +
      "</div></body></html>";
  }

  function checklistFileName() { return "NARA-AI-이관사전점검-" + kstStamp() + ".doc"; }

  function setChecklistStatus(msg, kind) {
    var el = $("dlChecklistStatus");
    if (!el) return;
    el.textContent = msg;
    el.className = "dl-status" + (kind ? " " + kind : "");
  }

  function downloadChecklist() {
    var list = visibleResults();
    if (!list.length) return;
    var f = buildDocBytes(checklistHtml());
    saveBlob(new Blob([f.bytes], { type: "application/msword;charset=utf-8" }), checklistFileName());
    var kb = (f.bytes.length / 1024).toFixed(1);
    setChecklistStatus("✓ 로컬 생성(외부 전송 0건) · " + kb + "KB · UTF-8 BOM " + (f.bom ? "확인" : "없음") +
      " · 깨진 문자 " + f.bad + "건 · UTF-8 " + (f.utf8 ? "검증 통과" : "검증 실패"),
      f.bom && !f.bad && f.utf8 ? "ok" : "warn");
  }

  /* ══════════════════ 공개·이관 통합 브리핑(.doc) ══════════════════
     기록관장·기관 보고용 A4 한 건. 공개여부 요약 · 정보공개법 제9조 제1항 8사유×보존기간
     교차표 · 사유별 근거 · 이관·평가 일정 · 4대 HITL 게이트 상태 · 조치 요청을 모읍니다. */

  function discDocTable(c) {
    var head = "<table class=dt><thead><tr><th style='width:26%'>비공개 사유 (정보공개법 제9조 제1항)</th>" +
      RET_ORDER.map(function (k) { return "<th style='width:8%'>" + esc(k) + "</th>"; }).join("") +
      "<th style='width:8%'>합계</th></tr></thead><tbody>";
    var body = c.rows.map(function (row) {
      var cells = RET_ORDER.map(function (k) {
        var n = row.cols[k] || 0;
        var bg = n >= 3 ? "#ffd2d8" : (n === 2 ? "#ffe9c7" : (n === 1 ? "#dce8fb" : "#f6f8fb"));
        return '<td class=c bgcolor="' + bg + '" style="background:' + bg + '">' + (n || "·") + "</td>";
      }).join("");
      return "<tr><td><b>제" + row.g.no + "호</b> " + esc(row.g.name) + '<br><span class=s>' + esc(row.g.hint) + "</span></td>" +
        cells + "<td class=c><b>" + row.total + "</b></td></tr>";
    }).join("");
    var totCells = RET_ORDER.map(function (k) { return "<td class=c><b>" + (c.retTot[k] || 0) + "</b></td>"; }).join("");
    return head + body + "<tr class=tot><td class=c><b>사유별 합계</b></td>" + totCells + "<td class=c><b>" + c.hit + "</b></td></tr></tbody></table>";
  }

  function discDocEvidence(c) {
    var rows = c.rows.filter(function (row) { return row.docs.length; });
    var head = "<table class=dt><thead><tr><th style='width:7%'>사유</th><th style='width:33%'>기록물</th><th style='width:9%'>보존기간</th><th style='width:10%'>공개 판정</th><th style='width:41%'>AI 판별 근거</th></tr></thead><tbody>";
    var body = rows.map(function (row) {
      return row.docs.map(function (x, i) {
        var vs = verdictState(x.r);
        return "<tr>" +
          (i === 0 ? "<td class=c rowspan=" + row.docs.length + "><b>제" + row.g.no + "호</b><br><span class=s>" + esc(row.g.short) + "</span></td>" : "") +
          "<td><b>" + esc(x.r.doc.title) + "</b><br><span class=s>" + esc(x.r.doc.agency || "—") + " · " + esc(x.r.doc.year) + "년 생산</span></td>" +
          "<td class=c>" + esc(x.ret) + "</td>" +
          "<td class=c>" + esc(vs.v ? vs.v.label : "—") + (vs.confirmed ? '<br><span class=s>G3 확정</span>' : "") + "</td>" +
          "<td>" + esc(x.evidence) + "</td></tr>";
      }).join("");
    }).join("");
    return head + (body || "<tr><td colspan=5 class=c><span class=s>제9조 사유가 확인된 기록물이 없습니다.</span></td></tr>") + "</tbody></table>";
  }

  function briefingScheduleRows(list, today, limit) {
    var evs = [];
    list.forEach(function (r) {
      var s = scheduleOf(r);
      s.items.forEach(function (o) {
        if (!o.date) return;
        var ms = milestoneState(o, today);
        evs.push({ s: s, o: o, ms: ms });
      });
    });
    var past = evs.filter(function (e) { return e.ms.k === "past"; });
    var future = evs.filter(function (e) { return e.ms.days >= 0; }).sort(function (a, b) { return a.ms.days - b.ms.days; });
    return {
      all: evs, past: past, future: future,
      soon: evs.filter(function (e) { return e.ms.k === "soon"; }),
      next: future[0] || null,
      show: future.slice(0, limit || 6)
    };
  }

  function gateMarkChars(r) {
    return GATES.map(function (g) {
      var st = hitlStatusOf(r.doc.id, g.id);
      return st === "approved" ? "○" : (st === "revise" ? "△" : "－");
    }).join(" ");
  }

  function briefingHtml() {
    var list = visibleResults();
    var n = list.length;
    var c = discCross(list);
    var st = reportStats(list);
    var docNo = "NARA-AI-브리핑-" + kstStamp().replace("-", "").slice(0, 8) + "-001";
    var today = todayKstNum();
    var sc = briefingScheduleRows(list, today, 6);
    var tv = list.map(transferVerdict);
    var pass = tv.filter(function (x) { return x.key === "ok"; }).length;
    var fix = tv.filter(function (x) { return x.key === "warn"; }).length;
    var hold = tv.filter(function (x) { return x.key === "hold"; }).length;
    var noneDocs = c.none;

    var summary =
      "<table class=sumt>" +
      "<tr><td class=k>대상 기록물</td><td class=c><b>" + n + "건</b></td><td class=k>공개</td><td class=c><b>" + c.open + "건</b></td>" +
      "<td class=k>부분공개</td><td class=c><b>" + c.partial + "건</b></td><td class=k>비공개</td><td class=c><b>" + c.closed + "건</b></td></tr>" +
      "<tr><td class=k>제9조 사유 확인</td><td class=c><b>" + c.hit + "건</b></td><td class=k>사유 미확인</td><td class=c><b>" + noneDocs.length + "건</b></td>" +
      "<td class=k>사유 중복</td><td class=c><b>" + c.dup + "건</b></td><td class=k>개인정보 탐지</td><td class=c><b>" + st.pii + "건</b></td></tr>" +
      "<tr><td class=k>이관 판정</td><td class=c><b>가능 " + pass + " · 보완 " + fix + " · 보류 " + hold + "</b></td>" +
      "<td class=k>HITL 게이트</td><td class=c><b>승인 " + st.ga + " · 보완 " + st.gr + " · 미검토 " + st.gp + "</b></td>" +
      "<td class=k>처분 일정</td><td colspan=3><b>" + sc.all.length + "건</b> · 기한 경과 " + sc.past.length + " · 90일 내 " + sc.soon.length + "" +
      (sc.next ? " · 다음 " + ymdText(sc.next.o.date) + " (" + esc(sc.next.s.doc.id) + " " + esc(sc.next.o.name) + ")" : " · 앞으로 남은 일정 없음") + "</td></tr>" +
      "<tr><td class=k>처리 방식</td><td colspan=7>LIVE API " + st.live + "건 · 스냅숏 " + st.snap + "건 · 휴리스틱 " + st.heur + "건" +
      (filterLine() ? " · 필터 " + esc(filterLine()) : "") + "</td></tr>" +
      "</table>";

    var noneTable = "<table class=dt><thead><tr><th style='width:6%'>연번</th><th style='width:38%'>기록물</th><th style='width:9%'>보존기간</th><th style='width:9%'>공개 판정</th><th style='width:38%'>AI 판정 근거 · 재검토 사항</th></tr></thead><tbody>" +
      (noneDocs.length ? noneDocs.map(function (x, i) {
        var vs = verdictState(x.r);
        var why = x.r.doc.years != null && Number(x.r.doc.years) < 30
          ? "생산 후 " + x.r.doc.years + "년 경과 — 30년 공개 원칙(공공기록물법 제35조①) 미도달로 비공개. 제9조 제1항 사유는 확인되지 않았습니다."
          : "제9조 제1항 사유가 확인되지 않았습니다. G3에서 비공개 유지 여부와 사유를 다시 확인해 주세요.";
        return "<tr><td class=c>" + (i + 1) + "</td><td><b>" + esc(x.r.doc.title) + "</b><br><span class=s>" + esc(x.r.doc.agency || "—") + " · " + esc(x.r.doc.year) + "년 생산</span></td>" +
          "<td class=c>" + esc(x.ret) + "</td><td class=c>" + esc(vs.v ? vs.v.label : "—") + "</td><td>" + esc(why) + "</td></tr>";
      }).join("") : "<tr><td colspan=5 class=c><span class=s>모든 비공개·부분공개 기록물에서 제9조 사유가 확인되었습니다.</span></td></tr>") + "</tbody></table>";

    var schedHead = "<table class=dt><thead><tr><th style='width:6%'>연번</th><th style='width:34%'>기록물</th><th style='width:9%'>보존기간</th><th style='width:21%'>일정</th><th style='width:14%'>도래일</th><th style='width:16%'>남은 기간 · 근거</th></tr></thead><tbody>";
    var schedBody = sc.show.length ? sc.show.map(function (e, i) {
      return "<tr><td class=c>" + (i + 1) + "</td><td><b>" + esc(e.s.doc.title) + "</b><br><span class=s>" + esc(e.s.doc.agency || "—") + " · " + esc(e.s.doc.year) + "년 생산</span></td>" +
        "<td class=c>" + esc(e.s.retention) + "</td><td>" + esc(e.o.name) + '<br><span class=s>시행령 ' + esc(e.o.law) + "</span></td>" +
        "<td class=c>" + ymdText(e.o.date) + "</td><td class=c>" + esc(e.ms.label) + "</td></tr>";
    }).join("") : "<tr><td colspan=6 class=c><span class=s>앞으로 도래하는 일정이 없습니다.</span></td></tr>";
    var schedTable = schedHead + schedBody + "</tbody></table>";

    var docHead = "<table class=dt><thead><tr><th style='width:5%'>연번</th><th style='width:23%'>기록물</th><th style='width:20%'>BRM 단위과제</th><th style='width:7%'>개인정보</th>" +
      "<th style='width:8%'>공개 판정</th><th style='width:14%'>제9조 사유</th><th style='width:8%'>보존기간</th><th style='width:10%'>기록관 이관</th><th style='width:6%'>HITL</th></tr></thead><tbody>";
    var docBody = list.map(function (r, i) {
      var d = discGroundsOf(r);
      var vs = verdictState(r);
      var rs = retentionState(r);
      var sch = scheduleOf(r);
      var intake = sch.items.filter(function (o) { return o.kind === "intake"; })[0];
      var groundTxt = d.status === "open" ? "— (공개)" : (d.grounds.length ? d.grounds.map(function (x) { return "제" + x.g.no + "호"; }).join(" · ") : "미확인");
      return "<tr><td class=c>" + (i + 1) + "</td><td><b>" + esc(r.doc.title) + "</b><br><span class=s>" + esc(r.doc.agency || "—") + " · " + esc(r.doc.year) + "년 생산</span></td>" +
        "<td>" + (r.brm ? esc(r.brm.name) + '<br><span class=s>신뢰도 ' + confPct(r.brm.confidence) + "</span>" : "<span class=s>미분류</span>") + "</td>" +
        "<td class=c>" + (r.pii ? r.pii.count + "건" : "—") + "</td>" +
        "<td class=c><b>" + esc(vs.v ? vs.v.label : "—") + "</b>" + (vs.confirmed ? '<br><span class=s>G3 확정</span>' : "") + "</td>" +
        "<td class=c>" + esc(groundTxt) + "</td><td class=c>" + esc(rs.label) + "</td>" +
        "<td class=c style='white-space:nowrap'>" + (intake && intake.date ? ymdText(intake.date) : "—") + "</td><td class=c>" + esc(gateMarkChars(r)).replace(/ /g, "<br>") + "</td></tr>";
    }).join("");
    var docTable = docHead + docBody + "</tbody></table>";

    var actions = [];
    if (noneDocs.length) actions.push("비공개·부분공개 " + (c.closed + c.partial) + "건 중 " + noneDocs.length + "건은 정보공개법 제9조 제1항 사유가 확인되지 않았습니다 (" + noneDocs.map(function (x) { return x.r.doc.title; }).slice(0, 3).join(", ") + (noneDocs.length > 3 ? " 외" : "") + "). G3 공개 심사에서 비공개 유지 여부와 사유를 확정해 주십시오.");
    if (st.gp) actions.push("HITL 게이트 미검토 " + st.gp + "개 (G1 " + gateCount(list, "classify").pending + " · G2 " + gateCount(list, "pii").pending + " · G3 " + gateCount(list, "disclosure").pending + " · G4 " + gateCount(list, "retention").pending + ") — 결재 전에 검토·승인이 필요합니다.");
    if (st.gr) actions.push("보완 요청이 남은 게이트 " + st.gr + "개 — 보완 결과를 재검토한 뒤 승인해 주십시오.");
    if (sc.past.length) actions.push("처분 일정 " + sc.all.length + "건 중 " + sc.past.length + "건의 기한이 이미 지났습니다. 이관·평가 이행 여부를 확인해 주십시오.");
    if (sc.soon.length) actions.push("90일 안에 도래하는 일정 " + sc.soon.length + "건 — " + sc.soon.slice(0, 3).map(function (e) { return ymdText(e.o.date) + " " + e.s.doc.id + " " + e.o.name; }).join(", ") + " (시행령 제32조①).");
    if (st.snap || st.heur) actions.push("처리 방식 — LIVE API " + st.live + "건 · 스냅숏 " + st.snap + "건 · 휴리스틱 " + st.heur + "건. 스냅숏·휴리스틱 결과는 시연용 폴백이므로 운영 판단 전에 API 연결 후 재실행해 주십시오.");
    actions.push("최종 공개·이관 결정과 서명은 기록물관리 전문가가 하며, AI는 사유 후보와 일정을 제시한 초안입니다 (공공기록물법 제35조 · 시행령 제25조·제32조, 정보공개법 제9조).");
    var actHtml = actions.map(function (t, i) { return "<p class=lead>" + (ORDINALS[i] || (i + 1) + ".") + ". " + esc(t) + "</p>"; }).join("");

    return "<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>" +
      "<head><meta http-equiv='Content-Type' content='text/html; charset=utf-8'>" +
      "<meta name=ProgId content=Word.Document><meta name=Generator content='NARA-AI Prototype'>" +
      "<title>공개·이관 통합 브리핑</title>" +
      "<!--[if gte mso 9]><xml><o:DocumentProperties><o:Title>공개·이관 통합 브리핑</o:Title><o:Author>국가기록원 NARA-AI</o:Author></o:DocumentProperties></xml><![endif]-->" +
      "<style>" +
      "@page{size:A4;margin:20mm 18mm 18mm 20mm}" +
      "@page WordSection1{size:210.0mm 297.0mm;margin:20.0mm 18.0mm 18.0mm 20.0mm;mso-page-orientation:portrait}" +
      "div.WordSection1{page:WordSection1}" +
      "body{font-family:'맑은 고딕','Malgun Gothic',sans-serif;font-size:10.5pt;line-height:1.65;color:#111;margin:0}" +
      "table{border-collapse:collapse}" +
      ".org{text-align:center;font-size:17pt;font-weight:700;letter-spacing:6pt;margin:0 0 2mm}" +
      ".rule{border-top:2.5pt solid #1f3864;border-bottom:.6pt solid #1f3864;height:2.5mm;margin-bottom:6mm}" +
      "table.meta{width:100%;border-collapse:collapse;margin-bottom:6mm}" +
      "table.meta td{border:.6pt solid #777;padding:2mm 3mm;font-size:9.5pt;vertical-align:top}" +
      "table.meta td.k{background:#eef2f8;width:16%;font-weight:700}" +
      ".t{text-align:center;font-size:15pt;font-weight:700;margin:4mm 0 5mm}" +
      ".lead{font-size:9.5pt;margin:0 0 1.5mm;line-height:1.6}" +
      "h4{font-size:10.5pt;margin:6mm 0 2mm}" +
      "table.sumt{width:100%;border-collapse:collapse;font-size:8.8pt;margin-bottom:2mm}" +
      "table.sumt td{border:.6pt solid #999;padding:1.7mm 2mm;vertical-align:middle}" +
      "table.sumt td.k{background:#eef2f8;font-weight:700;white-space:nowrap}" +
      "table.dt{width:100%;border-collapse:collapse;font-size:8pt;margin:0 0 3mm;table-layout:fixed;page-break-inside:auto}" +
      "table.dt th{border:.6pt solid #555;background:#eef2f8;padding:1.4mm 1.1mm;font-weight:700;font-size:7.6pt;text-align:center}" +
      "table.dt td{border:.6pt solid #999;padding:1.3mm 1.3mm;vertical-align:top;word-break:break-all}" +
      "table.dt tr{page-break-inside:avoid}" +
      "table.dt tr.tot td{background:#f1f4f9;font-size:7.6pt}" +
      "td.c{text-align:center}" +
      ".s{font-size:7.2pt;color:#555}" +
      ".warn{font-size:8pt;color:#7a4b00;border:.6pt solid #c39a4a;background:#fdf6e8;padding:2.5mm;margin-top:6mm}" +
      "table.approval{width:60mm;border-collapse:collapse;margin-left:auto;margin-top:6mm;font-size:8.5pt}" +
      "table.approval td{border:.6pt solid #555;padding:2mm;text-align:center;height:14mm;vertical-align:middle}" +
      "table.approval td.h{height:6mm;background:#eef2f8;font-weight:700}" +
      ".signoff{text-align:center;font-size:10pt;margin:2mm 0}" +
      "</style></head><body><div class=WordSection1>" +
      "<p class=org>국가기록원</p><div class=rule></div>" +
      "<table class=meta>" +
      "<tr><td class=k>문서번호</td><td>" + esc(docNo) + "</td><td class=k>작성일시</td><td>" + esc(kstText()) + "</td></tr>" +
      "<tr><td class=k>수신</td><td>기록관장</td><td class=k>참조</td><td>기록물정책과 · 공개심사 담당</td></tr>" +
      "<tr><td class=k>제목</td><td colspan=3>공개·이관 통합 브리핑 (공개 판정 · 제9조 사유 × 보존기간 · 이관 일정 · HITL 검토 현황)</td></tr>" +
      "<tr><td class=k>대상</td><td colspan=3>" + n + "건 · 공개 " + c.open + " · 부분공개 " + c.partial + " · 비공개 " + c.closed + "</td></tr>" +
      (filterLine() ? "<tr><td class=k>필터</td><td colspan=3>" + esc(filterLine()) + " — 분포 요약에서 고른 조건의 기록물만 담았습니다.</td></tr>" : "") +
      "</table>" +
      "<p class=t>공개·이관 통합 브리핑</p>" +
      "<p class=lead>1. 관련 : 공공기록물법 제35조(공개) · 시행령 제25조(기록관리기준표) · 제26조(보존기간) · 제32조(기록물의 이관), 정보공개법 제9조(비공개 대상 정보)</p>" +
      "<p class=lead>2. 위와 같이 " + n + "건의 공개 판정과 이관 준비 현황을 공개 사유·보존기간·처분 일정·HITL 검토 순으로 한 문서에 정리해 보고합니다.</p>" +
      "<h4>가. 핵심 요약</h4>" + summary +
      "<h4>나. 비공개 사유 × 보존기간 교차표</h4>" +
      "<p class=lead>비공개·부분공개로 판정된 " + (c.closed + c.partial) + "건을 정보공개법 제9조 제1항 8개 사유와 교차한 결과입니다. 한 기록물이 여러 사유에 해당하면 사유별로 각각 셉니다.</p>" +
      discDocTable(c) +
      "<h4>다. 사유별 판별 근거</h4>" + discDocEvidence(c) +
      "<h4>라. 사유 미확인 기록물 (G3 재검토 대상)</h4>" + noneTable +
      "<h4>마. 이관·평가 일정 (도래 임박순)</h4>" +
      "<p class=lead>기산일은 시행령 제26조⑤에 따라 생산연도 다음 해 1월 1일로 잡았습니다. 영구기록물관리기관 이관은 제40조①, 평가·폐기는 제53조①②를 따르며, 보존기간은 G4 확정값이 있으면 확정값입니다.</p>" + schedTable +
      "<div style='page-break-inside:avoid'><h4>바. 문서별 통합 현황</h4>" +
      "<p class=lead>HITL 열은 G1 분류 · G2 비식별 · G3 공개 · G4 보존 순서이며, ○ 승인 · △ 보완 요청 · － 미검토입니다.</p>" + docTable + "</div>" +
      "<h4>사. 조치 요청 사항</h4>" + actHtml +
      "<div class=warn>본 브리핑은 NARA-AI 프로토타입의 시연 결과로 생성되었습니다. BRM 분류·개인정보 탐지·공개 판정·사유 후보는 AI의 초안이며, 최종 공개·이관 결정은 기록물관리 전문가의 HITL 승인을 거쳐야 합니다. (공공기록물법 제19조·제35조, 정보공개법 제9조)</div>" +
      "<p class=signoff style='margin-top:10mm'>" + esc(kstDate()) + "</p>" +
      "<p class=signoff>국가기록원장</p>" +
      "<table class=approval><tr><td class=h>담당</td><td class=h>검토</td><td class=h>승인</td></tr><tr><td></td><td></td><td></td></tr></table>" +
      "<p style='font-size:8pt;color:#555;margin-top:6mm'>끝.</p>" +
      "</div></body></html>";
  }

  function briefingFileName() { return "NARA-AI-공개이관통합브리핑-" + kstStamp() + ".doc"; }

  function setBriefStatus(msg, kind) {
    var el = $("dlBriefStatus");
    if (!el) return;
    el.textContent = msg;
    el.className = "dl-status" + (kind ? " " + kind : "");
  }

  function downloadBriefing() {
    var list = visibleResults();
    if (!list.length) return;
    var f = buildDocBytes(briefingHtml());
    saveBlob(new Blob([f.bytes], { type: "application/msword;charset=utf-8" }), briefingFileName());
    var kb = (f.bytes.length / 1024).toFixed(1);
    setBriefStatus("✓ 로컬 생성(외부 전송 0건) · " + kb + "KB · UTF-8 BOM " + (f.bom ? "확인" : "없음") +
      " · 깨진 문자 " + f.bad + "건 · UTF-8 " + (f.utf8 ? "검증 통과" : "검증 실패"),
      f.bom && !f.bad && f.utf8 ? "ok" : "warn");
  }

  /* ══════════════════ A4 1장 이관·공개 심의 요약 브리핑(.doc) ══════════════════
     기관 담당자가 바로 결재·공유할 수 있는 한 장짜리 요약본입니다.
     회의록(안건·의결 전문)과 통합 브리핑(교차표·근거 전문)과 달리,
       가. 심의 개요  나. 공개 판정·제9조 사유  다. 보존기간·이관·다음 법정 기한
       라. HITL 4게이트  마. 조치 요청  + 결재란
     만 담아 A4 한 쪽에 맞춥니다. 화면 언어(KO/EN)에 맞춰 본문도 함께 전환하며,
     문자열 조립 → Blob 생성만 하고 외부로 보내지 않습니다(UTF-8 BOM). */

  var GROUND_EN = {
    1: "statutory secrecy",
    2: "national security · diplomacy",
    3: "protection of life and property",
    4: "trials and investigations",
    5: "audit · regulation · tendering",
    6: "personal information",
    7: "management and trade secrets",
    8: "real-estate speculation"
  };

  function onePagerIsEN() { return document.documentElement.getAttribute("data-lang") === "en"; }

  function onePagerLabels(en) {
    return en ? {
      org: "NATIONAL ARCHIVES OF KOREA",
      kind: "BRIEF",
      docTitle: "Transfer &amp; disclosure review — summary briefing",
      docNo: "Document No.", issued: "Issued", to: "To", cc: "cc", subject: "Subject", recs: "Records", filter: "Filter",
      toVal: "Head of the National Archives", ccVal: "Records Policy Division · disclosure review",
      subjectVal: "<b>NARA-AI transfer &amp; disclosure review — one-page summary for approval</b>",
      recsVal: function (n, o, p, c) { return n + " records · open " + o + " · partial " + p + " · closed " + c; },
      filterVal: function (f) { return f + " — only the records currently on screen are included."; },
      rel: "1. Basis: Public Records Act art. 35; Enforcement Decree arts. 26(5), 32(1), 40(1), 53(1)(2); Official Information Disclosure Act art. 9.",
      lead: function (n) { return "2. The disclosure decision, exemption grounds, retention and transfer position, statutory deadlines and HITL review state of the " + n + " records above are summarised below for approval and circulation."; },
      h1: "A. Overview", h2: "B. Disclosure decision and exemption grounds", h3: "C. Retention, transfer and next statutory deadline",
      h4: "D. HITL gates", h5: "E. Action requested",
      kRecs: "Records", kOpen: "Open", kPartial: "Partial", kClosed: "Closed",
      kHit: "Grounds found", kNone: "No ground found", kPass: "Transfer ready", kFix: "Revise or hold",
      kPii: "PII found", kG3: "G3 confirmed", kG4: "G4 confirmed", kSrc: "Processing",
      kUnit: function (v) { return v + "<span class=u> rec.</span>"; },
      disclosure: "Disclosure decision", count: "Records", share: "Share",
      grounds: "Exemption ground (Act art. 9(1))", gCount: "Records",
      gRow: function (no, name, cnt) { return "art. 9(1)" + no + ". — " + name; },
      gNoneRow: "Grounds unidentified (G3 re-review)", dupNote: function (d) { return d ? "Records citing several grounds (" + d + ") are counted under each." : "Each record is counted under every ground it cites."; },
      retention: "Retention", transfer: "Transfer decision",
      tReady: "Ready to transfer", tRev: "Transfer after revision", tHold: "On hold",
      due: "Next statutory deadlines", dueNone: "No upcoming statutory deadline.",
      dueRow: function (d, id, name, ms) { return d + " · " + id + " · " + name + " · " + ms; },
      gateHead: ["G1 Classification", "G2 Redaction", "G3 Disclosure", "G4 Retention"],
      gApproved: "Approved", gRevise: "Revision", gPending: "Pending",
      act1: function (k) { return k + (k === 1 ? " closed or partially closed record has" : " closed or partially closed records have") + " no art. 9(1) ground identified — fix the ground and whether closure continues at G3."; },
      act2: function (p, a, b, c2, d) { return p + " HITL decisions are still pending (G1 " + a + " · G2 " + b + " · G3 " + c2 + " · G4 " + d + ") — review and approve before sign-off."; },
      act3: function (n, d, id, name) { return n + (n === 1 ? " statutory deadline falls" : " statutory deadlines fall") + " within 90 days; the nearest is " + d + " (" + id + " " + name + ")."; },
      actPast: function (n) { return n + (n === 1 ? " deadline has" : " deadlines have") + " already passed — confirm whether transfer or appraisal took place."; },
      actOk: "No blocking issue found. Approve the summary and keep the full review minutes and briefing on file.",
      warn: "AI draft only · final decision requires the records officer's HITL approval (Public Records Act art. 35; Disclosure Act art. 9).",
      signLead: function (d) { return "The above is submitted for approval on " + d + "."; },
      signOrg: "Director-General, National Archives of Korea",
      appr: ["Prepared", "Reviewed", "Approved"], end: "— End —",
      fileTitle: "Transfer &amp; disclosure review — summary briefing",
      srcLive: "LIVE", srcSnap: "SNAPSHOT", srcHeur: "RULE",
      noRecords: "No records",
      aiDraft: "AI draft"
    } : {
      org: "국가기록원",
      kind: "요약",
      docTitle: "이관·공개 심의 요약 브리핑",
      docNo: "문서번호", issued: "작성일시", to: "수신", cc: "참조", subject: "제목", recs: "대상", filter: "필터",
      toVal: "기록관장", ccVal: "기록물정책과 · 공개심사 담당",
      subjectVal: "<b>NARA-AI 이관·공개 심의 요약 브리핑</b> — 결재용 A4 1장",
      recsVal: function (n, o, p, c) { return n + "건 · 공개 " + o + " · 부분공개 " + p + " · 비공개 " + c; },
      filterVal: function (f) { return f + " — 지금 화면에 보이는 기록물만 담았습니다."; },
      rel: "1. 근거: 공공기록물법 제35조, 시행령 제26조⑤·제32조①·제40조①·제53조①②, 정보공개법 제9조",
      lead: function (n) { return "2. 위 " + n + "건의 공개 판정·비공개 사유·보존기간·이관 판정·법정 기한·HITL 검토 상태를 한 장에 요약하여 아래와 같이 보고합니다."; },
      h1: "가. 심의 개요", h2: "나. 공개 판정과 비공개 사유", h3: "다. 보존기간·이관·다음 법정 기한",
      h4: "라. HITL 4게이트", h5: "마. 조치 요청",
      kRecs: "대상 기록물", kOpen: "공개", kPartial: "부분공개", kClosed: "비공개",
      kHit: "제9조 사유 확인", kNone: "사유 미확인", kPass: "이관 가능", kFix: "보완·보류",
      kPii: "개인정보 탐지", kG3: "G3 확정", kG4: "G4 확정", kSrc: "처리 방식",
      kUnit: function (v) { return v + "<span class=u>건</span>"; },
      disclosure: "공개여부", count: "건수", share: "비율",
      grounds: "비공개 사유 (정보공개법 제9조 제1항)", gCount: "건수",
      gRow: function (no, name, cnt) { return "제" + no + "호 " + name; },
      gNoneRow: "사유 미확인 (G3 재검토)", dupNote: function (d) { return d ? "사유가 여러 개인 기록물 " + d + "건은 사유별로 각각 셉니다." : "기록물마다 해당하는 사유에 각각 셉니다."; },
      retention: "보존기간", transfer: "이관 판정",
      tReady: "가능", tRev: "보완 후 이관", tHold: "보류",
      due: "다음 법정 기한", dueNone: "앞으로 도래하는 법정 기한이 없습니다.",
      dueRow: function (d, id, name, ms) { return d + " · " + id + " · " + name + " · " + ms; },
      gateHead: ["G1 분류 확정", "G2 비식별", "G3 공개여부", "G4 보존기간"],
      gApproved: "승인", gRevise: "보완", gPending: "미검토",
      act1: function (k) { return "비공개·부분공개 " + k + "건 중 사유 미확인 건이 있습니다 — G3에서 제9조 제1항 사유와 비공개 유지 여부를 확정해 주십시오."; },
      act2: function (p, a, b, c2, d) { return "HITL 미검토 " + p + "개 (G1 " + a + " · G2 " + b + " · G3 " + c2 + " · G4 " + d + ") — 결재 전에 검토·승인이 필요합니다."; },
      act3: function (n, d, id, name) { return "90일 안에 도래하는 법정 기한 " + n + "건 — 가장 가까운 일정은 " + d + " (" + id + " " + name + ")입니다."; },
      actPast: function (n) { return "기한이 이미 지난 일정 " + n + "건 — 이관·평가 이행 여부를 확인해 주십시오."; },
      actOk: "결재를 막는 쟁점이 없습니다. 이 요약으로 결재하고, 전체 회의록·통합 브리핑을 함께 보관해 주십시오.",
      warn: "AI 초안 · 최종 결정은 기록물관리 전문가의 HITL 승인 (공공기록물법 제35조, 정보공개법 제9조)",
      signLead: function (d) { return "위와 같이 " + d + "자로 이관·공개 심의 결과를 요약하여 보고합니다."; },
      signOrg: "국가기록원장",
      appr: ["담당", "검토", "승인"], end: "끝.",
      fileTitle: "이관·공개 심의 요약 브리핑",
      srcLive: "LIVE", srcSnap: "스냅숏", srcHeur: "휴리스틱",
      noRecords: "대상 없음",
      aiDraft: "AI 초안"
    };
  }

  function onePagerHtml() {
    var en = onePagerIsEN();
    var L = onePagerLabels(en);
    var list = visibleResults();
    var n = list.length;
    var c = discCross(list);
    var dd = distCounts(list);
    var st = reportStats(list);
    var today = todayKstNum();
    var sc = briefingScheduleRows(list, today, 2);
    var tv = list.map(transferVerdict);
    var pass = tv.filter(function (x) { return x.key === "ok"; }).length;
    var fix = tv.filter(function (x) { return x.key === "warn"; }).length;
    var hold = tv.filter(function (x) { return x.key === "hold"; }).length;
    var g1 = gateCount(list, "classify"), g2 = gateCount(list, "pii"),
        g3 = gateCount(list, "disclosure"), g4 = gateCount(list, "retention");
    var pending = g1.pending + g2.pending + g3.pending + g4.pending;
    var revise = g1.revise + g2.revise + g3.revise + g4.revise;
    var docNo = (en ? "NARA-AI-BRIEF-" : "NARA-AI-심의요약-") + kstStamp().replace(/-/g, "").slice(0, 8) + "-001";
    var kn = kstNow();
    var signDate = en ? (kn.year + "-" + kn.month + "-" + kn.day) : kstDate();
    var RET_EN = { "영구": "Permanent", "준영구": "Semi-permanent", "30년": "30 yrs", "10년": "10 yrs", "5년": "5 yrs", "3년": "3 yrs", "1년": "1 yr" };

    function pct(a) { return n ? (a / n * 100).toFixed(0) + "%" : "—"; }

    /* 가. 심의 개요 — 2행 × 8칸 */
    var srcTxt = (st.snap || st.heur)
      ? L.srcLive + " " + st.live + " · " + L.srcSnap + " " + st.snap + " · " + L.srcHeur + " " + st.heur
      : L.srcLive + " " + st.live;
    var overview =
      "<table class=sumt><colgroup><col style='width:15%'><col style='width:8%'><col style='width:15%'><col style='width:8%'><col style='width:15%'><col style='width:8%'><col style='width:15%'><col style='width:16%'></colgroup>" +
      "<tr><td class=k>" + L.kRecs + "</td><td class=c><b>" + n + "</b></td>" +
      "<td class=k>" + L.kOpen + "</td><td class=c><b>" + c.open + "</b></td>" +
      "<td class=k>" + L.kPartial + "</td><td class=c><b>" + c.partial + "</b></td>" +
      "<td class=k>" + L.kClosed + "</td><td class=c><b>" + c.closed + "</b></td></tr>" +
      "<tr><td class=k>" + L.kHit + "</td><td class=c><b>" + c.hit + "</b></td>" +
      "<td class=k>" + L.kNone + "</td><td class=c><b>" + c.none.length + "</b></td>" +
      "<td class=k>" + L.kPass + "</td><td class=c><b>" + pass + "</b></td>" +
      "<td class=k>" + L.kFix + "</td><td class=c><b>" + (fix + hold) + "</b></td></tr>" +
      "<tr><td class=k>" + L.kPii + "</td><td class=c><b>" + st.pii + "</b></td>" +
      "<td class=k>" + L.kG3 + "</td><td class=c><b>" + dd.g3 + " / " + n + "</b></td>" +
      "<td class=k>" + L.kG4 + "</td><td class=c><b>" + dd.g4 + " / " + n + "</b></td>" +
      "<td class=k>" + L.kSrc + "</td><td class=c><b>" + esc(srcTxt) + "</b></td></tr>" +
      "</table>";

    /* 나. 공개여부 분포 + 제9조 사유 상위 3 */
    var vRows = [["open", L.kOpen], ["partial", L.kPartial], ["closed", L.kClosed]].map(function (p) {
      var cnt = dd.v[p[0]] || 0;
      return "<tr><td>" + p[1] + "</td><td class=c><b>" + cnt + "</b></td><td class=c>" + pct(cnt) + "</td></tr>";
    }).join("");
    var vTable = "<table class=dt><thead><tr><th style='width:52%'>" + L.disclosure + "</th><th style='width:24%'>" + L.count + "</th><th style='width:24%'>" + L.share + "</th></tr></thead><tbody>" +
      vRows + "</tbody></table>";

    var reasonRows = c.rows.filter(function (x) { return x.total > 0; })
      .sort(function (a, b) { return b.total - a.total; }).slice(0, 3);
    var rTable = "<table class=dt><thead><tr><th style='width:76%'>" + L.grounds + "</th><th style='width:24%'>" + L.gCount + "</th></tr></thead><tbody>" +
      (reasonRows.length ? reasonRows.map(function (x) {
        var nm = en ? (GROUND_EN[x.g.no] || x.g.short) : x.g.short;
        return "<tr><td>" + L.gRow(x.g.no, esc(nm)) + "</td><td class=c><b>" + x.total + "</b></td></tr>";
      }).join("") : "<tr><td class=s colspan=2>" + (en ? "No closed or partially closed record cites an art. 9(1) ground." : "비공개·부분공개 기록물에 제9조 사유가 없습니다.") + "</td></tr>") +
      "<tr><td>" + L.gNoneRow + "</td><td class=c><b>" + c.none.length + "</b></td></tr>" +
      "</tbody></table>";

    /* 다. 보존기간 분포 + 이관 판정 + 다음 법정 기한 2건 */
    var retBits = RET_ORDER.map(function (k) {
      var cnt = dd.ret[k] || 0;
      return cnt ? "<span class=rb><b>" + esc(en ? (RET_EN[k] || k) : k) + "</b> " + cnt + "</span>" : "";
    }).join("") || "<span class=s>—</span>";
    var retTable = "<table class=rt><tr><td class=k>" + L.retention + "</td><td class=retcell>" + retBits + "</td></tr></table>";

    var trRows =
      "<tr><td>" + L.tReady + "</td><td class=c><b>" + pass + "</b></td></tr>" +
      "<tr><td>" + L.tRev + "</td><td class=c><b>" + fix + "</b></td></tr>" +
      "<tr><td>" + L.tHold + "</td><td class=c><b>" + hold + "</b></td></tr>";
    var trTable = "<table class=dt><thead><tr><th style='width:70%'>" + L.transfer + "</th><th style='width:30%'>" + L.count + "</th></tr></thead><tbody>" + trRows + "</tbody></table>";

    var dueRows = sc.show.length ? sc.show.map(function (e) {
      return "<tr><td class=duecell>" + L.dueRow(ymdText(e.o.date), esc(e.s.doc.id), esc(en ? dueNameEn(e.o.kind) : e.o.name), esc(deadlineText(e.ms))) + "</td></tr>";
    }).join("") : "<tr><td class='s duecell'>" + L.dueNone + "</td></tr>";
    var dueTable = "<table class=dt><thead><tr><th>" + L.due + "</th></tr></thead><tbody>" + dueRows + "</tbody></table>";

    /* 라. HITL 4게이트 */
    var gateTable = "<table class=gt><thead><tr><th style='width:16%'></th>" +
      L.gateHead.map(function (h) { return "<th>" + h + "</th>"; }).join("") + "</tr></thead><tbody>" +
      "<tr><td class=k>" + L.gApproved + "</td>" + [g1, g2, g3, g4].map(function (g) { return "<td class=c><b>" + g.approved + "</b></td>"; }).join("") + "</tr>" +
      "<tr><td class=k>" + L.gRevise + "</td>" + [g1, g2, g3, g4].map(function (g) { return "<td class=c><b>" + g.revise + "</b></td>"; }).join("") + "</tr>" +
      "<tr><td class=k>" + L.gPending + "</td>" + [g1, g2, g3, g4].map(function (g) { return "<td class=c><b>" + g.pending + "</b></td>"; }).join("") + "</tr>" +
      "</tbody></table>";

    /* 붙임. 심의 대상 기록물 — 최대 5건 요약 */
    var TV_SHORT = en ? { ok: "Ready", warn: "Revise", hold: "Hold" } : { ok: "가능", warn: "보완", hold: "보류" };
    var annexRows = list.slice(0, 5).map(function (r, i) {
      var vs = verdictState(r), rs = retentionState(r), v = transferVerdict(r);
      var vLabel = vs.v ? (en ? ({ open: "Open", partial: "Partial", closed: "Closed" }[vs.v.key] || vs.v.label) : vs.v.label) : "—";
      return "<tr><td class=c>" + (i + 1) + "</td><td class=c>" + esc(r.doc.id) + "</td>" +
        "<td class=nw>" + esc(r.doc.title) + "</td>" +
        "<td class=c>" + esc(vLabel) + "</td>" +
        "<td class=c>" + esc(en ? (RET_EN[rs.label] || rs.label) : rs.label) + "</td>" +
        "<td class='c tv-" + v.key + "'>" + esc(TV_SHORT[v.key] || v.label) + "</td></tr>";
    }).join("");
    var annex = "<table class=dt><colgroup><col style='width:6%'><col style='width:11%'><col style='width:47%'><col style='width:12%'><col style='width:12%'><col style='width:12%'></colgroup>" +
      "<thead><tr><th>" + (en ? "No." : "연번") + "</th><th>" + (en ? "ID" : "문서ID") + "</th><th>" + (en ? "Record" : "기록물") + "</th>" +
      "<th>" + L.disclosure + "</th><th>" + L.retention + "</th><th>" + (en ? "Transfer" : "이관") + "</th></tr></thead><tbody>" +
      annexRows + "</tbody></table>" +
      (n > 5 ? "<p class=s style='margin:.3mm 0 0'>" + (en ? "and " + (n - 5) + " more — see the review minutes." : "외 " + (n - 5) + "건 — 심의 회의록 참조.") + "</p>" : "");

    /* 마. 조치 요청 — 최대 3건 */
    var acts = [];
    if (c.none.length) acts.push(L.act1(c.none.length));
    if (pending || revise) acts.push(L.act2(pending + revise, g1.pending + g1.revise, g2.pending + g2.revise, g3.pending + g3.revise, g4.pending + g4.revise));
    if (sc.past.length) acts.push(L.actPast(sc.past.length));
    else if (sc.soon.length) acts.push(L.act3(sc.soon.length, ymdText(sc.soon[0].o.date), sc.soon[0].s.doc.id, en ? dueNameEn(sc.soon[0].o.kind) : sc.soon[0].o.name));
    if (!acts.length) acts.push(L.actOk);
    acts = acts.slice(0, 3);
    var actHtml = acts.map(function (t, i) {
      return "<p class=act><b>" + (i + 1) + ".</b> " + esc(t) + "</p>";
    }).join("");

    return "<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>" +
      "<head><meta http-equiv='Content-Type' content='text/html; charset=utf-8'>" +
      "<meta name=ProgId content=Word.Document><meta name=Generator content='NARA-AI Prototype'>" +
      "<title>" + L.fileTitle + "</title>" +
      "<!--[if gte mso 9]><xml><o:DocumentProperties><o:Title>" + L.fileTitle + "</o:Title><o:Author>NARA-AI</o:Author></o:DocumentProperties></xml><![endif]-->" +
      "<style>" +
      "@page{size:A4;margin:16mm 16mm 14mm 16mm}" +
      "@page WordSection1{size:210.0mm 297.0mm;margin:16.0mm 16.0mm 14.0mm 16.0mm;mso-page-orientation:portrait}" +
      "div.WordSection1{page:WordSection1}" +
      "body{font-family:'Malgun Gothic','맑은 고딕','Segoe UI',sans-serif;font-size:9.2pt;line-height:1.4;color:#111;margin:0}" +
      "table{border-collapse:collapse}" +
      ".org{text-align:center;font-size:12pt;font-weight:700;letter-spacing:4pt;margin:0 0 .6mm}" +
      ".rule{border-top:2.2pt solid #1f3864;border-bottom:.6pt solid #1f3864;height:1.1mm;margin-bottom:1.6mm}" +
      "table.meta{width:100%;border-collapse:collapse;margin-bottom:1.8mm}" +
      "table.meta td{border:.6pt solid #777;padding:1mm 1.8mm;font-size:8.4pt;vertical-align:middle}" +
      "table.meta td.k{background:#eef2f8;width:12%;font-weight:700;white-space:nowrap}" +
      ".t{text-align:center;font-size:12pt;font-weight:700;margin:.9mm 0 1.1mm}" +
      ".lead{font-size:8.2pt;margin:0 0 .5mm;line-height:1.38;color:#222}" +
      "h4{font-size:8.6pt;margin:1mm 0 .55mm;page-break-after:avoid;color:#1f3864;border-left:2.2pt solid #1f3864;padding-left:1.6mm}" +
      "table.sumt{width:100%;border-collapse:collapse;font-size:8.2pt;margin-bottom:.6mm;table-layout:fixed}" +
      "table.sumt td{border:.6pt solid #999;padding:.75mm 1.3mm;vertical-align:middle}" +
      "table.sumt td.k{background:#f3f6fb;font-weight:700}" +
      "table.dt{width:100%;border-collapse:collapse;font-size:7.7pt;table-layout:fixed;page-break-inside:avoid}" +
      "table.dt th{border:.6pt solid #555;background:#eef2f8;padding:.7mm 1.1mm;font-weight:700;font-size:7.4pt;text-align:center}" +
      "table.dt td{border:.6pt solid #999;padding:.5mm 1.1mm;vertical-align:middle;word-break:break-all}" +
      "table.dt tr{page-break-inside:avoid}" +
      "table.duo{width:100%;border-collapse:collapse;page-break-inside:avoid}" +
      "table.duo td.col{padding:0;vertical-align:top;border:0}" +
      "table.rt{width:100%;border-collapse:collapse;font-size:7.9pt;page-break-inside:avoid;table-layout:fixed}" +
      "table.rt td{border:.6pt solid #999;padding:.7mm 1.3mm;vertical-align:middle}" +
      "table.rt td.k{background:#eef2f8;font-weight:700;white-space:nowrap;width:16%;text-align:center}" +
      "table.gt{width:100%;border-collapse:collapse;font-size:8pt;table-layout:fixed;page-break-inside:avoid}" +
      "table.gt th{border:.6pt solid #555;background:#eef2f8;padding:.7mm 1mm;font-weight:700;font-size:7.4pt;text-align:center}" +
      "table.gt td{border:.6pt solid #999;padding:.6mm 1mm;text-align:center;vertical-align:middle}" +
      "table.gt td.k{background:#f3f6fb;font-weight:700;white-space:nowrap;text-align:left}" +
      "td.c{text-align:center}" +
      ".u{font-size:6.8pt;font-weight:400;color:#555;margin-left:.4mm}" +
      ".s{font-size:7.2pt;color:#555}" +
      ".rb{display:inline-block;border:.5pt solid #b9c5d8;background:#f6f8fc;border-radius:1.2mm;padding:.3mm 1.2mm;margin:.3mm .8mm .3mm 0;font-size:7.6pt;white-space:nowrap}" +
      "td.retcell{padding:1mm 1.3mm}" +
      "td.duecell{font-size:7.7pt;padding:1mm 1.3mm}" +
      "td.nw{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      ".tv-ok b,.tv-ok{color:#0b6b4f}" +
      ".tv-warn{color:#8a5a00}" +
      ".tv-hold{color:#6b7280}" +
      ".act{font-size:8.1pt;margin:0 0 .6mm;line-height:1.38}" +
      ".warn{font-size:6.9pt;color:#6b4a12;border:.5pt solid #c39a4a;background:#fdf6e8;padding:1mm 1.6mm;margin:1.2mm 0 0;line-height:1.3}" +
      "td.apc{padding:.8mm!important;vertical-align:middle}" +
      "table.approval{width:100%;border-collapse:collapse;margin:0;font-size:7.3pt;page-break-inside:avoid}" +
      "table.approval td{border:.6pt solid #666;padding:.4mm;text-align:center;height:9.5mm;vertical-align:middle}" +
      "table.approval td.h{height:4mm;background:#eef2f8;font-weight:700;font-size:6.5pt;letter-spacing:-.15pt}" +
      ".signoff{text-align:right;font-size:8.3pt;margin:.4mm 0}" +
      "</style></head><body><div class=WordSection1>" +
      "<p class=org>" + L.org + "</p><div class=rule></div>" +
      "<table class=meta><colgroup><col style='width:11%'><col style='width:27%'><col style='width:10%'><col style='width:30%'><col style='width:22%'></colgroup>" +
      "<tr><td class=k>" + L.docNo + "</td><td>" + esc(docNo) + "</td><td class=k>" + L.issued + "</td><td>" + esc(kstText()) + "</td>" +
      "<td class=apc rowspan=" + (filterLine() ? 5 : 4) + "><table class=approval><tr><td class=h>" + L.appr[0] + "</td><td class=h>" + L.appr[1] + "</td><td class=h>" + L.appr[2] + "</td></tr><tr><td></td><td></td><td></td></tr></table></td></tr>" +
      "<tr><td class=k>" + L.to + "</td><td>" + L.toVal + "</td><td class=k>" + L.cc + "</td><td>" + L.ccVal + "</td></tr>" +
      "<tr><td class=k>" + L.subject + "</td><td colspan=3>" + L.subjectVal + "</td></tr>" +
      "<tr><td class=k>" + L.recs + "</td><td colspan=3>" + L.recsVal(n, c.open, c.partial, c.closed) + "</td></tr>" +
      (filterLine() ? "<tr><td class=k>" + L.filter + "</td><td colspan=3>" + L.filterVal(esc(filterLine())) + "</td></tr>" : "") +
      "</table>" +
      "<p class=t>" + L.docTitle + "</p>" +
      "<p class=lead>" + esc(L.rel) + "</p>" +
      "<p class=lead>" + esc(L.lead(n)) + "</p>" +
      "<h4>" + L.h1 + "</h4>" + overview +
      "<h4>" + L.h2 + "</h4>" +
      "<table class=duo><tr><td class=col style='width:44%;padding-right:2.4mm'>" + vTable + "</td><td class=col style='width:56%'>" + rTable + "</td></tr></table>" +
      (c.dup ? "<p class=s style='margin:.3mm 0 0;font-size:6.9pt'>" + esc(L.dupNote(c.dup)) + "</p>" : "") +
      "<h4>" + L.h3 + "</h4>" + retTable +
      "<table class=duo style='margin-top:1.2mm'><tr><td class=col style='width:40%;padding-right:2.4mm'>" + trTable + "</td>" +
      "<td class=col style='width:60%'>" + dueTable + "</td></tr></table>" +
      "<h4>" + L.h4 + "</h4>" + gateTable +
      "<h4>" + L.h5 + "</h4>" + actHtml +
      "<h4>" + (en ? "Attachment. Records under review" : "붙임. 심의 대상 기록물") + (n > 5 ? " (" + n + (en ? ")" : "건)") : "") + "</h4>" + annex +
      "<div class=warn>" + esc(L.warn) + "</div>" +
      "<p class=signoff style='margin-top:1.8mm'>" + esc(L.signLead(signDate)) + "</p>" +
      "<p class=signoff><b>" + L.signOrg + "</b></p>" +
      "<p style='font-size:7pt;color:#666;margin:1.6mm 0 0;text-align:left'>" + L.end + "</p>" +
      "</div></body></html>";
  }

  /* 일정 이름의 영문 표기 — .doc 요약 브리핑에서만 사용 */
  function dueNameEn(kind) {
    if (kind === "intake") return "Transfer to records centre";
    if (kind === "archive") return "Transfer to permanent archive";
    if (kind === "appraise") return "Appraisal and disposal";
    return kind || "";
  }

  function onePagerFileName() {
    return (onePagerIsEN() ? "NARA-AI_review-brief_1p_" : "NARA-AI-심의요약브리핑-") + kstStamp() + ".doc";
  }

  function setOnePagerStatus(msg, kind) {
    var el = $("dlBrief1Status");
    if (!el) return;
    el.textContent = msg;
    el.className = "dl-status" + (kind ? " " + kind : "");
  }

  function downloadOnePager() {
    var list = visibleResults();
    if (!list.length) return;
    var f = buildDocBytes(onePagerHtml());
    saveBlob(new Blob([f.bytes], { type: "application/msword;charset=utf-8" }), onePagerFileName());
    var kb = (f.bytes.length / 1024).toFixed(1);
    var en = onePagerIsEN();
    setOnePagerStatus((en
      ? "✓ One A4 page · generated locally (0 B sent) · "
      : "✓ A4 1장 · 로컬 생성(외부 전송 0건) · ") + kb + "KB · UTF-8 BOM " + (f.bom ? (en ? "verified" : "확인") : (en ? "missing" : "없음")) +
      " · " + (en ? "broken characters " : "깨진 문자 ") + f.bad + (en ? "" : "건") + " · UTF-8 " + (f.utf8 ? (en ? "valid" : "검증 통과") : (en ? "failed" : "검증 실패")),
      f.bom && !f.bad && f.utf8 ? "ok" : "warn");
  }

  /* ══════════════════ 처리과 기록물관리 담당자 인수인계 매뉴얼(.doc) ══════════════════
     담당자 교체 시 인계자가 넘기고 인수자가 확인해야 할 것을 한 장에 모읍니다.
       ① 인계 목록 — 문서별 분류·개인정보·공개·보존기간(G4)·이관 판정과 다음 법정 기한
       ② 미확정 G1~G4 대기 건 — 게이트별 승인·보완·미검토와 인수자 조치
       ③ 법정 기한 — 기록관 이관·영구기록물관리기관 이관·보존가치 평가 도래일
       ④ 인계·인수 확인과 결재란
     기존 .doc 내보내기와 같이 문자열을 조립해 Blob으로만 만들고(UTF-8 BOM), 외부로 보내지 않습니다. */

  var GATE_ACTION = {
    classify: "BRM 분류 경로 확정 (시행령 제25조)",
    pii: "비식별 범위 승인 (개인정보보호법 제21조)",
    disclosure: "공개여부·제9조 사유 확정 (법 제35조)",
    retention: "보존기간 확정 (시행령 제26조)"
  };

  function deadlineText(ms) {
    if (ms.k === "past") return "지남 " + Math.abs(ms.days) + "일";
    if (ms.days === 0) return "오늘";
    return "D-" + ms.days;
  }

  function handoverNextMilestone(r, today) {
    var s = scheduleOf(r);
    var next = null;
    s.items.forEach(function (o) {
      if (!o.date) return;
      var ms = milestoneState(o, today);
      if (ms.days >= 0 && (!next || ms.days < next.ms.days)) next = { o: o, ms: ms };
    });
    if (!next) {
      s.items.forEach(function (o) {
        if (!o.date) return;
        var ms = milestoneState(o, today);
        if (!next || ms.days > next.ms.days) next = { o: o, ms: ms };
      });
    }
    return next;
  }

  function handoverGateWait(list, gid) {
    return list.filter(function (r) {
      var s = hitlStatusOf(r.doc.id, gid);
      return s === "pending" || s === "revise";
    }).map(function (r) {
      var gr = gateRow(r.doc.id, GATES.filter(function (g) { return g.id === gid; })[0]);
      return { r: r, label: gr.label, key: gr.key, note: gr.note };
    });
  }

  function handoverHtml() {
    var list = visibleResults();
    var n = list.length;
    var today = todayKstNum();
    var st = reportStats(list);
    var tv = list.map(transferVerdict);
    var pass = tv.filter(function (x) { return x.key === "ok"; }).length;
    var fix = tv.filter(function (x) { return x.key === "warn"; }).length;
    var hold = tv.filter(function (x) { return x.key === "hold"; }).length;
    var sc = briefingScheduleRows(list, today, 0);
    var docNo = "NARA-AI-인수인계-" + kstStamp().replace("-", "").slice(0, 8) + "-001";

    var waitAll = [];
    GATES.forEach(function (g) {
      var w = handoverGateWait(list, g.id);
      waitAll.push({ g: g, docs: w });
    });
    var waitCount = waitAll.reduce(function (a, x) { return a + x.docs.length; }, 0);
    var waitDocIds = {};
    waitAll.forEach(function (x) { x.docs.forEach(function (w) { waitDocIds[w.r.doc.id] = 1; }); });
    var waitDocCount = Object.keys(waitDocIds).length;

    /* ① 인계 목록 */
    var listRows = list.map(function (r, i) {
      var vs = verdictState(r), rs = retentionState(r);
      var v = transferVerdict(r);
      var ms = handoverNextMilestone(r, today);
      var when = ms ? "<b class=nb>" + ymdText(ms.o.date) + "</b><br><span class=s>" + esc(ms.o.name) + " · <span class=nb>" + deadlineText(ms.ms) + "</span></span>" : "<span class=s>일정 없음</span>";
      return "<tr><td class=c>" + (i + 1) + "</td>" +
        "<td class=c>" + esc(r.doc.id) + "</td>" +
        "<td><b>" + esc(r.doc.title) + "</b><br><span class=s>" + esc(r.doc.agency || "—") + " · " + (r.doc.year === "—" ? "생산연도 미입력" : esc(r.doc.year) + "년 생산") + "</span></td>" +
        "<td class=c><b>" + esc(rs.label) + "</b>" + (rs.confirmed ? "<br><span class=s>G4 확정</span>" : "<br><span class=s>G4 제안값</span>") + "</td>" +
        "<td class=c>" + esc(vs.v ? vs.v.label : "—") + (vs.confirmed ? "<br><span class=s>G3 확정</span>" : "") + "</td>" +
        '<td class="c nb">' + esc(gateMarks(r)) + "</td>" +
        '<td class="c vt-' + v.key + '"><b>' + esc(v.label) + "</b></td>" +
        "<td class=c>" + when + "</td></tr>";
    }).join("");

    var listTable = "<table class=hl>" +
      "<thead><tr><th style='width:5%'>연번</th><th style='width:7%'>문서ID</th><th style='width:23%'>기록물</th>" +
      "<th style='width:8%'>보존기간</th><th style='width:8%'>공개여부</th><th style='width:15%'>G1 G2 G3 G4</th>" +
      "<th style='width:11%'>이관 판정</th><th style='width:23%'>다음 법정 기한</th></tr></thead>" +
      "<tbody>" + listRows + "</tbody></table>";

    /* ② 미확정 G1~G4 대기 건 */
    var gateSummary = "<table class=gw><thead><tr><th style='width:7%'>게이트</th><th style='width:17%'>명칭</th>" +
      "<th style='width:28%'>법적 근거</th><th style='width:9%'>승인</th><th style='width:9%'>보완</th>" +
      "<th style='width:10%'>미검토</th><th style='width:20%'>인수인계 판정</th></tr></thead><tbody>" +
      waitAll.map(function (x) {
        var c = gateCount(list, x.g.id);
        var v = gateVerdict(c, n);
        return "<tr><td class=c><b>" + x.g.num + "</b></td><td>" + esc(x.g.name) + "</td>" +
          "<td>" + esc(x.g.law) + "</td><td class=c>" + c.approved + "</td><td class=c>" + c.revise + "</td>" +
          "<td class=c>" + c.pending + "</td>" + '<td class="c vt-' + v.key + '"><b>' + esc(v.label) + "</b></td></tr>";
      }).join("") + "</tbody></table>";

    var waitBlocks = waitAll.filter(function (x) { return x.docs.length; }).map(function (x) {
      var rows = x.docs.map(function (w, i) {
        return "<tr><td class=c>" + (i + 1) + "</td><td><b>" + esc(w.r.doc.title) + "</b><br><span class=s>" + esc(w.r.doc.id) + " · " + esc(w.r.doc.agency || "—") + "</span></td>" +
          '<td class="c st-' + w.key + '"><b>' + esc(w.label) + "</b></td>" +
          "<td>" + esc(GATE_ACTION[x.g.id] || "게이트 검토 완료") + (w.note ? "<br><span class=s>" + esc(w.note) + "</span>" : "") + "</td></tr>";
      }).join("");
      return "<div style='page-break-inside:avoid'><p class=lead style='margin-top:3mm'><b>" + x.g.num + " " + esc(x.g.name) + "</b> — 대기 " + x.docs.length + "건 · " + esc(x.g.law) + "</p>" +
        "<table class=gw><thead><tr><th style='width:5%'>연번</th><th style='width:38%'>기록물</th><th style='width:16%'>현재 상태</th><th style='width:41%'>인수자 조치</th></tr></thead><tbody>" + rows + "</tbody></table></div>";
    }).join("");

    var waitIntro = waitCount
      ? "<p class=lead>4개 게이트의 미확정(미검토·보완 요청) 검토가 <b>" + waitCount + "건</b>(기록물 " + waitDocCount + "건) 있습니다. 인수자는 아래 건을 먼저 검토·승인한 뒤 인계 목록을 확정해 주세요.</p>"
      : "<p class=lead>4개 게이트가 모두 승인되어 미확정 대기 건이 없습니다. 인계 목록과 법정 기한을 확인하고 인계·인수 서명을 진행해 주세요.</p>";

    /* ③ 법정 기한 — 임박한 순서로, 지난 일정은 최근 것부터 */
    var evs = sc.all.slice().sort(function (a, b) {
      var af = a.ms.days >= 0, bf = b.ms.days >= 0;
      if (af && bf) return a.ms.days - b.ms.days;
      if (!af && !bf) return b.ms.days - a.ms.days;
      return af ? -1 : 1;
    });
    var shown = evs.slice(0, 40);
    var dRows = shown.map(function (e, i) {
      return "<tr><td class=c>" + (i + 1) + "</td>" +
        "<td><b>" + esc(e.s.doc.title) + "</b><br><span class=s>" + esc(e.s.doc.id) + " · " + esc(e.s.doc.agency || "—") + "</span></td>" +
        "<td class=c>" + esc(e.o.name) + "</td>" +
        "<td class=c><span class=nb><b>" + ymdText(e.o.date) + "</b></span></td>" +
        '<td class="c st-' + (e.ms.k === "past" ? "revise" : (e.ms.k === "soon" ? "approved" : "pending")) + '"><b class=nb>' + deadlineText(e.ms) + "</b></td>" +
        "<td>" + esc("공공기록물법 시행령 " + e.o.law) + "<br><span class=s>" + esc(e.o.why) + "</span></td></tr>";
    }).join("");
    var deadlineTable = "<table class=hl><thead><tr><th style='width:5%'>연번</th><th style='width:25%'>기록물</th>" +
      "<th style='width:14%'>일정</th><th style='width:11%'>법정 기한</th><th style='width:11%'>남은 기간</th><th style='width:34%'>근거 법령 · 산정 사유</th></tr></thead><tbody>" +
      (dRows || "<tr><td colspan=6 class=c><span class=s>산출된 처분 일정이 없습니다.</span></td></tr>") + "</tbody></table>" +
      (evs.length > shown.length ? "<p class=s>※ 지면 관계로 임박한 " + shown.length + "건만 실었습니다. 전체 " + evs.length + "건은 일정 캘린더(.ics)로 내려받아 확인해 주세요.</p>" : "");

    var summary =
      "<table class=sumt>" +
      "<tr><td class=k>인계 대상</td><td class=c><b>" + n + "건</b></td><td class=k>이관 가능</td><td class=c><b>" + pass + "건</b></td>" +
      "<td class=k>보완 후 이관</td><td class=c><b>" + fix + "건</b></td><td class=k>보류</td><td class=c><b>" + hold + "건</b></td></tr>" +
      "<tr><td class=k>미확정 G1~G4</td><td class=c><b>" + waitCount + "건</b></td><td class=k>게이트 승인</td><td class=c><b>" + st.ga + " / " + st.gates + "</b></td>" +
      "<td class=k>처분 일정</td><td class=c><b>" + sc.all.length + "건</b></td><td class=k>기한 경과</td><td class=c><b>" + sc.past.length + "건</b></td></tr>" +
      "<tr><td class=k>다음 기한</td><td colspan=3>" + (sc.next ? "<b>" + ymdText(sc.next.o.date) + "</b> · " + esc(sc.next.s.doc.id) + " " + esc(sc.next.o.name) + " (D-" + sc.next.ms.days + ")" : "앞으로 남은 일정 없음") + "</td>" +
      "<td class=k>처리 방식</td><td colspan=3>LIVE API " + st.live + "건 · 스냅숏 " + st.snap + "건 · 휴리스틱 " + st.heur + "건" + (filterLine() ? " · 필터 " + esc(filterLine()) : "") + "</td></tr>" +
      "</table>";

    var steps =
      "<p class=lead>가. 인계 전 — 아래 ②의 미확정 G1~G4 대기 건을 인수자와 함께 검토하고 승인·보완을 마칩니다.</p>" +
      "<p class=lead>나. 인계 목록 확정 — 「이관 가능」 건만 이관목록에 등재하고, 보완·보류 건은 사유와 재검토 기한을 적어 넘깁니다.</p>" +
      "<p class=lead>다. 법정 기한 등록 — ③의 일정을 일정 캘린더(.ics)로 내려받아 7일 전·1일 전 알림과 함께 기관 캘린더에 등록합니다.</p>" +
      "<p class=lead>라. 인계·인수 확인 — 인계자·인수자가 인계 목록과 미확정 사항을 대조한 뒤 아래 확인란에 서명합니다.</p>" +
      "<p class=lead>마. 기록관 이관 — 기록관 이관 기한(시행령 제32조①) 안에 이관목록·보존상자 편철을 갖춰 관할 기록관에 인계합니다.</p>" +
      "<p class=lead>바. 영구기록물관리기관 이관·평가 — 보존기간 30년 이상은 제40조①, 평가·폐기는 제53조①② 일정을 인수자가 승계합니다.</p>";

    return "<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>" +
      "<head><meta http-equiv='Content-Type' content='text/html; charset=utf-8'>" +
      "<meta name=ProgId content=Word.Document><meta name=Generator content='NARA-AI Prototype'>" +
      "<title>처리과 기록물관리 담당자 인수인계 매뉴얼</title>" +
      "<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->" +
      "<!--[if gte mso 9]><xml><o:DocumentProperties><o:Title>처리과 기록물관리 담당자 인수인계 매뉴얼</o:Title><o:Author>국가기록원 NARA-AI</o:Author></o:DocumentProperties></xml><![endif]-->" +
      "<style>" +
      "@page{size:A4;margin:20mm 18mm 18mm 20mm}" +
      "@page WordSection1{size:210.0mm 297.0mm;margin:20.0mm 18.0mm 18.0mm 20.0mm;mso-page-orientation:portrait}" +
      "div.WordSection1{page:WordSection1}" +
      "body{font-family:'맑은 고딕','Malgun Gothic',sans-serif;font-size:10.5pt;line-height:1.65;color:#111;margin:0}" +
      "table{border-collapse:collapse}" +
      ".org{text-align:center;font-size:17pt;font-weight:700;letter-spacing:6pt;margin:0 0 2mm}" +
      ".rule{border-top:2.5pt solid #1f3864;border-bottom:.6pt solid #1f3864;height:2.5mm;margin-bottom:6mm}" +
      "table.meta{width:100%;border-collapse:collapse;margin-bottom:6mm}" +
      "table.meta td{border:.6pt solid #777;padding:2mm 3mm;font-size:9.5pt;vertical-align:top}" +
      "table.meta td.k{background:#eef2f8;width:16%;font-weight:700}" +
      ".t{text-align:center;font-size:15pt;font-weight:700;margin:4mm 0 5mm}" +
      ".lead{font-size:9.5pt;margin:0 0 1.4mm;line-height:1.6}" +
      "h4{font-size:10.5pt;margin:6mm 0 2mm}" +
      "table.sumt{width:100%;border-collapse:collapse;font-size:8.8pt;margin-bottom:3mm}" +
      "table.sumt td{border:.6pt solid #999;padding:1.7mm 2mm;vertical-align:middle}" +
      "table.sumt td.k{background:#eef2f8;font-weight:700;white-space:nowrap}" +
      "table.hl{width:100%;border-collapse:collapse;font-size:8pt;margin:0 0 3mm;table-layout:fixed;page-break-inside:auto}" +
      "table.hl th{border:.6pt solid #555;background:#eef2f8;padding:1.4mm 1.2mm;font-weight:700;font-size:7.8pt;text-align:center}" +
      "table.hl td{border:.6pt solid #999;padding:1.3mm 1.4mm;vertical-align:top;word-break:keep-all;overflow-wrap:break-word}" +
      "table.hl tr{page-break-inside:avoid}" +
      "td.nb,.nb{white-space:nowrap}" +
      "table.gw{width:100%;border-collapse:collapse;font-size:8pt;margin:0 0 3mm;table-layout:fixed;page-break-inside:avoid}" +
      "table.gw th{border:.6pt solid #555;background:#eef2f8;padding:1.4mm 1.2mm;font-weight:700;font-size:7.8pt;text-align:center}" +
      "table.gw td{border:.6pt solid #999;padding:1.3mm 1.4mm;vertical-align:top;word-break:keep-all;overflow-wrap:break-word}" +
      "table.sig{width:100%;border-collapse:collapse;font-size:8.5pt;margin:2mm 0 4mm;table-layout:fixed}" +
      "table.sig th{border:.6pt solid #555;background:#eef2f8;padding:1.6mm;font-weight:700;text-align:center}" +
      "table.sig td{border:.6pt solid #777;padding:2mm;height:13mm;vertical-align:middle}" +
      "td.c{text-align:center}" +
      ".s{font-size:7.4pt;color:#555}" +
      ".st-approved b{color:#0b6b4f}" +
      ".st-revise b{color:#a3273a}" +
      ".st-pending b{color:#6b7280}" +
      ".vt-ok b{color:#0b6b4f}" +
      ".vt-warn b{color:#a3273a}" +
      ".vt-hold b{color:#6b7280}" +
      ".warn{font-size:8pt;color:#7a4b00;border:.6pt solid #c39a4a;background:#fdf6e8;padding:2.5mm;margin-top:5mm}" +
      "table.approval{width:60mm;border-collapse:collapse;margin-left:auto;margin-top:4mm;font-size:8.5pt}" +
      "table.approval td{border:.6pt solid #555;padding:2mm;text-align:center;height:14mm;vertical-align:middle}" +
      "table.approval td.h{height:6mm;background:#eef2f8;font-weight:700}" +
      ".signoff{text-align:center;font-size:10pt;margin:1.5mm 0}" +
      "</style></head><body><div class=WordSection1>" +
      "<p class=org>국가기록원</p><div class=rule></div>" +
      "<table class=meta>" +
      "<tr><td class=k>문서번호</td><td>" + esc(docNo) + "</td><td class=k>작성일시</td><td>" + esc(kstText()) + "</td></tr>" +
      "<tr><td class=k>인계자</td><td>처리과 기록물관리 담당자 (전임)</td><td class=k>인수자</td><td>처리과 기록물관리 담당자 (후임)</td></tr>" +
      "<tr><td class=k>참조</td><td colspan=3>기록관 기록물관리 전문가 · 기록물정책과</td></tr>" +
      "<tr><td class=k>제목</td><td colspan=3>처리과 기록물관리 담당자 인수인계 매뉴얼 (인계 목록 · 미확정 G1~G4 대기 건 · 법정 기한 · 결재란)</td></tr>" +
      "<tr><td class=k>대상</td><td colspan=3>" + n + "건 · 미확정 게이트 " + waitCount + "건 · 처분 일정 " + sc.all.length + "건" +
      (filterLine() ? " · 필터 " + esc(filterLine()) : "") + " · 인수인계 예정일 ______년 ___월 ___일</td></tr>" +
      "</table>" +
      "<p class=t>처리과 기록물관리 담당자 인수인계 매뉴얼</p>" +
      "<p class=lead>1. 관련 : 공공기록물법 제19조(기록물의 관리 등) · 제35조(공개) · 시행령 제25조(기록관리기준표) · 제26조(보존기간) · 제32조(기록물의 이관) · 제40조(영구기록물관리기관 이관) · 제53조(보존가치 평가), 개인정보보호법 제21조</p>" +
      "<p class=lead>2. 처리과 기록물관리 담당자가 교체될 때 인계자가 넘기고 인수자가 승계해야 할 기록물의 판정 상태·미확정 사항·법정 기한을 아래와 같이 정리하였습니다. 인수자는 각 항목을 대조한 뒤 확인란에 서명해 주세요.</p>" +
      "<h4>가. 인수인계 요약</h4>" + summary +
      "<h4>나. 인계 목록</h4>" +
      "<p class=lead>G1~G4 열은 왼쪽부터 분류 · 비식별 · 공개 · 보존기간이며 ○ 승인 · △ 보완 요청 · － 미검토입니다. 보존기간·공개여부는 게이트 승인 시 확정값을 씁니다.</p>" + listTable +
      "<h4>다. 미확정 G1~G4 대기 건</h4>" + waitIntro + gateSummary + waitBlocks +
      "<h4>라. 법정 기한</h4>" +
      "<p class=lead>기산일은 시행령 제26조⑤에 따라 생산연도 다음 해 1월 1일로 잡았습니다. 기한이 지난 일정은 이행 여부를 먼저 확인해 주세요.</p>" + deadlineTable +
      "<h4>마. 인수인계 절차</h4>" + steps +
      "<div style='page-break-inside:avoid'><h4>바. 인계·인수 확인</h4>" +
      "<table class=sig><tr><th style='width:9%'>구분</th><th style='width:17%'>소속</th><th style='width:22%'>직위</th><th style='width:16%'>성명</th><th style='width:22%'>서명</th><th style='width:14%'>일자</th></tr>" +
      "<tr><td class=c><b>인계자</b></td><td>처리과</td><td>기록물관리 담당자</td><td></td><td></td><td></td></tr>" +
      "<tr><td class=c><b>인수자</b></td><td>처리과</td><td>기록물관리 담당자</td><td></td><td></td><td></td></tr>" +
      "<tr><td class=c><b>확인자</b></td><td>기록관</td><td>기록물관리 전문가</td><td></td><td></td><td></td></tr></table>" +
      "<div class=warn>본 매뉴얼은 NARA-AI 프로토타입의 시연 결과로 생성되었습니다. BRM 분류·개인정보 탐지·공개 판정·보존기간은 AI의 초안이며, 최종 결정과 서명은 인수자인 기록물관리 전문가가 합니다. 스냅숏·휴리스틱으로 표시된 항목은 API 연결 전 실측 스냅숏 또는 로컬 규칙으로 산출한 값이고, G4 미확정 건의 보존기간은 AI 제안값입니다. (공공기록물법 제19조 · 제35조, 시행령 제26조 · 제32조)</div>" +
      "<p class=signoff style='margin-top:8mm'>" + esc(kstDate()) + "</p>" +
      "<p class=signoff>국가기록원장</p>" +
      "<p class=lead style='text-align:right;margin:5mm 0 0'><b>결재란</b></p>" +
      "<table class=approval><tr><td class=h>담당</td><td class=h>검토</td><td class=h>승인</td></tr><tr><td></td><td></td><td></td></tr></table>" +
      "<p class=s>붙임 1. 인계 목록 2. 이관·평가 일정 캘린더(.ics) 3. HITL 감사로그(.csv·.json)</p>" +
      "<p style='font-size:8pt;color:#555;margin-top:4mm'>끝.</p>" +
      "</div>" +
      "</div></body></html>";
  }

  function handoverFileName() { return "NARA-AI-처리과-인수인계-매뉴얼-" + kstStamp() + ".doc"; }

  function setHandoverStatus(msg, kind) {
    var el = $("dlHandoverStatus");
    if (!el) return;
    el.textContent = msg;
    el.className = "dl-status" + (kind ? " " + kind : "");
  }

  function downloadHandover() {
    var list = visibleResults();
    if (!list.length) return;
    var f = buildDocBytes(handoverHtml());
    saveBlob(new Blob([f.bytes], { type: "application/msword;charset=utf-8" }), handoverFileName());
    var kb = (f.bytes.length / 1024).toFixed(1);
    var wait = 0;
    list.forEach(function (r) {
      GATES.forEach(function (g) {
        var s = hitlStatusOf(r.doc.id, g.id);
        if (s === "pending" || s === "revise") wait++;
      });
    });
    setHandoverStatus("✓ 로컬 생성(외부 전송 0건) · " + list.length + "건 · 미확정 G1~G4 " + wait + "건 · " + kb + "KB · UTF-8 BOM " + (f.bom ? "확인" : "없음") +
      " · 깨진 문자 " + f.bad + "건 · UTF-8 " + (f.utf8 ? "검증 통과" : "검증 실패"),
      f.bom && !f.bad && f.utf8 ? "ok" : "warn");
  }

  /* ══════════════════ HITL 감사추적 로그 (.csv / .json) ══════════════════ */
  /* 04 섹션의 G1~G4 승인·보완 결정을 시각·사유·재작업 회차까지 모아
     브라우저 안에서만(Blob) CSV·JSON으로 만듭니다. 외부 전송 0건. */

  /* ══════════════════ 기록물 공개·이관 심의 회의록(.doc) ══════════════════
     지금 보이는 필터·교차표·이관 판정 결과를 심의위원회 회의록 한 건으로 정리합니다.
     안건 · 참석자 · 심의 의결 요약 · 후속 조치 기한을 담고, 원문 개인정보는 담지 않습니다
     (문서 본문·마스킹 본문·연락처를 넣지 않고, 탐지 건수만 기재). */

  var MEET_MEMBERS = [
    { role: "위원장", org: "국가기록원 기록관", title: "기록관장", note: "심의 총괄" },
    { role: "위원", org: "국가기록원 기록관", title: "기록물관리 전문가", note: "분류·보존기간" },
    { role: "위원", org: "국가기록원 기록관", title: "기록물관리 전문가", note: "공개·비공개 심사" },
    { role: "위원", org: "처리과", title: "기록물관리 담당자", note: "이관 대상 설명" },
    { role: "위원", org: "처리과", title: "개인정보보호 담당자", note: "비식별 범위" },
    { role: "간사", org: "국가기록원 기록물정책과", title: "담당", note: "회의록 작성" }
  ];

  function plusDays(n) {
    var p = kstNow();
    var t = Date.UTC(parseInt(p.year, 10), parseInt(p.month, 10) - 1, parseInt(p.day, 10)) + n * 86400000;
    var d = new Date(t);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
  }

  function meetDecision(approved, total, revise) {
    if (total && approved === total) return { k: "ok", text: "원안 가결" };
    if (revise) return { k: "warn", text: "조건부 가결 (보완 후 재상정)" };
    if (approved > 0) return { k: "hold", text: "일부 가결 · 미확정 건 계속 심의" };
    return { k: "hold", text: "보류 · 차기 회의 계속 심의" };
  }

  function meetAgenda() {
    var list = visibleResults();
    var n = list.length;
    var g1 = gateCount(list, "classify"), g2 = gateCount(list, "pii"),
        g3 = gateCount(list, "disclosure"), g4 = gateCount(list, "retention");
    var c = discCross(list);
    var tv = list.map(transferVerdict);
    var pass = tv.filter(function (x) { return x.key === "ok"; }).length;
    var fix = tv.filter(function (x) { return x.key === "warn"; }).length;
    var hold = tv.filter(function (x) { return x.key === "hold"; }).length;
    var piiTotal = list.reduce(function (a, r) { return a + (r.pii ? r.pii.count : 0); }, 0);
    var retText = RET_ORDER.filter(function (k) { return c.retTot[k]; })
      .map(function (k) { return k + " " + c.retTot[k] + "건"; }).join(" · ") || "해당 없음";

    var rows = [];
    rows.push({
      no: "제1호",
      name: "공개여부 심의",
      law: "공공기록물법 제35조 · 정보공개법 제9조 제1항",
      target: "대상 " + n + "건",
      summary: "공개 " + c.open + "건 · 부분공개 " + c.partial + "건 · 비공개 " + c.closed + "건 (G3 확정 " + g3.approved + "/" + n + ")" +
        (c.none.length ? " — 비공개 사유 미확인 " + c.none.length + "건은 제4호 안건으로 회부" : ""),
      d: meetDecision(g3.approved, n, g3.revise)
    });
    rows.push({
      no: "제2호",
      name: "보존기간 확정",
      law: "공공기록물법 시행령 제26조 · 별표 1",
      target: "대상 " + n + "건",
      summary: "보존기간 분포 " + retText + " (G4 확정 " + g4.approved + "/" + n + ")",
      d: meetDecision(g4.approved, n, g4.revise)
    });
    rows.push({
      no: "제3호",
      name: "기록관·영구기록물관리기관 이관 판정",
      law: "공공기록물법 시행령 제32조① · 제40조①",
      target: "대상 " + n + "건",
      summary: "이관 가능 " + pass + "건 · 보완 후 이관 " + fix + "건 · 보류 " + hold + "건 (G1~G4 승인 완료 기준)",
      d: meetDecision(pass, n, fix)
    });
    rows.push({
      no: "제4호",
      name: "비공개 사유 확인 · 비식별 범위",
      law: "정보공개법 제9조 제1항 · 개인정보보호법 제21조",
      target: "비공개·부분공개 " + (c.partial + c.closed) + "건",
      summary: "사유 확인 " + c.hit + "건(중복 사유 " + c.dup + "건) · 사유 미확인 " + c.none.length + "건 · 개인정보 탐지 " + piiTotal + "건(비식별 " + g2.approved + "/" + n + ")",
      d: c.none.length
        ? { k: "warn", text: "사유 미확인 " + c.none.length + "건을 G3 재심의에 회부" }
        : { k: g2.approved === n ? "ok" : "hold", text: g2.approved === n ? "원안 가결" : "비식별 범위 재확인 후 가결" }
    });
    return rows;
  }

  function meetingHtml() {
    var list = visibleResults();
    var n = list.length;
    var today = todayKstNum();
    var st = reportStats(list);
    var pc = kstNow();
    var docNo = "NARA-AI-심의-" + kstStamp().replace("-", "").slice(0, 8) + "-001";
    var tv = list.map(transferVerdict);
    var pass = tv.filter(function (x) { return x.key === "ok"; }).length;
    var fix = tv.filter(function (x) { return x.key === "warn"; }).length;
    var hold = tv.filter(function (x) { return x.key === "hold"; }).length;
    var agendas = meetAgenda();
    var dd = distCounts(list);

    /* ── 안건 표 ── */
    var agendaTable = "<table class=mt><thead><tr><th style='width:8%'>안건</th><th style='width:17%'>안건명</th>" +
      "<th style='width:15%'>대상</th><th style='width:32%'>심의 내용 (AI 초안 기준)</th>" +
      "<th style='width:15%'>법적 근거</th><th style='width:13%'>의결</th></tr></thead><tbody>" +
      agendas.map(function (a) {
        return "<tr><td class=c><b>" + esc(a.no) + "</b></td><td><b>" + esc(a.name) + "</b></td>" +
          "<td class=c>" + esc(a.target) + "</td><td>" + esc(a.summary) + "</td>" +
          "<td class=s>" + esc(a.law) + "</td>" +
          '<td class="c st-' + a.d.k + '"><b>' + esc(a.d.text) + "</b></td></tr>";
      }).join("") + "</tbody></table>";

    /* ── 의결 요약 (공개여부 · 보존기간 분포) ── */
    function distRows(kind) {
      var out = "";
      if (kind === "v") {
        ["open", "partial", "closed"].forEach(function (k) {
          var cnt = dd.v[k] || 0;
          out += "<tr><td class=c>" + esc(VERDICT[k].label) + "</td><td class=c><b>" + cnt + "</b></td>" +
            "<td class=c>" + (n ? (cnt / n * 100).toFixed(1) : "0.0") + "%</td></tr>";
        });
        if (dd.v.none) out += "<tr><td class=c>미판정</td><td class=c><b>" + dd.v.none + "</b></td><td class=c>—</td></tr>";
      } else {
        RET_ORDER.forEach(function (k) {
          var cnt = dd.ret[k] || 0;
          out += "<tr><td class=c>" + esc(k) + "</td><td class=c><b>" + cnt + "</b></td>" +
            "<td class=c>" + (n ? (cnt / n * 100).toFixed(1) : "0.0") + "%</td></tr>";
        });
      }
      return out;
    }
    var summaryTable = "<table class=two><tr>" +
      "<td style='width:50%;vertical-align:top'><table class=mt><thead><tr><th style='width:44%'>공개여부</th><th style='width:28%'>건수</th><th style='width:28%'>비율</th></tr></thead><tbody>" +
      distRows("v") + "</tbody></table>" +
      "<p class=s>G3 확정 " + dd.g3 + "건 · AI 초안 " + (n - dd.g3) + "건</p></td>" +
      "<td style='width:50%;vertical-align:top'><table class=mt><thead><tr><th style='width:44%'>보존기간</th><th style='width:28%'>건수</th><th style='width:28%'>비율</th></tr></thead><tbody>" +
      distRows("r") + "</tbody></table>" +
      "<p class=s>G4 확정 " + dd.g4 + "건 · AI 제안 " + (n - dd.g4) + "건</p></td></tr></table>";

    /* ── 심의 대상 기록물 목록 (원문·마스킹 본문 없이 메타데이터만) ── */
    var listRows = list.map(function (r, i) {
      var vs = verdictState(r), rs = retentionState(r), v = transferVerdict(r);
      return "<tr><td class=c>" + (i + 1) + "</td><td class=c>" + esc(r.doc.id) + "</td>" +
        "<td><b>" + esc(r.doc.title) + "</b><br><span class=s>" + esc(r.doc.agency || "—") + " · " +
        (r.doc.year === "—" ? "생산연도 미입력" : esc(r.doc.year) + "년 생산") + "</span></td>" +
        "<td class=c>" + esc(rs.label) + (rs.confirmed ? "<br><span class=s>G4 확정</span>" : "<br><span class=s>G4 제안</span>") + "</td>" +
        "<td class=c>" + esc(vs.v ? vs.v.label : "—") + (vs.confirmed ? "<br><span class=s>G3 확정</span>" : "") + "</td>" +
        '<td class="c nb">' + esc(gateMarks(r)) + "</td>" +
        '<td class="c vt-' + v.key + '"><b class=nb>' + esc(v.label) + "</b></td>" +
        "<td class=c>" + (r.pii && r.pii.count ? r.pii.count + "건" : "—") + "</td></tr>";
    }).join("");
    var listTable = "<table class=hl><thead><tr><th style='width:5%'>연번</th><th style='width:7%'>문서ID</th>" +
      "<th style='width:30%'>기록물</th><th style='width:11%'>보존기간</th><th style='width:11%'>공개여부</th>" +
      "<th style='width:15%'>G1~G4</th><th style='width:13%'>이관 판정</th><th style='width:8%'>개인정보</th></tr></thead><tbody>" +
      (listRows || "<tr><td colspan=8 class=c><span class=s>심의 대상 기록물이 없습니다.</span></td></tr>") + "</tbody></table>";

    /* ── 참석자 ── */
    var attendRows = MEET_MEMBERS.map(function (m) {
      return "<tr><td class=c>" + esc(m.role) + "</td><td>" + esc(m.org) + "</td><td>" + esc(m.title) + "</td>" +
        "<td class=s>" + esc(m.note) + "</td><td></td><td></td></tr>";
    }).join("");
    var attendTable = "<table class=sig><tr><th style='width:10%'>구분</th><th style='width:26%'>소속</th>" +
      "<th style='width:22%'>직위</th><th style='width:18%'>심의 역할</th><th style='width:14%'>성명</th><th style='width:10%'>서명</th></tr>" +
      attendRows + "</table>";

    /* ── 후속 조치 기한 ── */
    var d7 = ymdText(plusDays(7)), d14 = ymdText(plusDays(14)), d30 = ymdText(plusDays(30));
    var acts = [];
    GATES.forEach(function (g) {
      var c = gateCount(list, g.id);
      if (!c.pending && !c.revise) return;
      acts.push({
        what: g.num + " " + g.name + " — 대기 " + (c.pending + c.revise) + "건 검토·승인",
        who: "처리과 기록물관리 담당자 · 기록관",
        when: d7, why: g.law
      });
    });
    if (dd.g3 < n || dd.g4 < n) {
      acts.push({ what: "G3 미확정 " + (n - dd.g3) + "건 · G4 미확정 " + (n - dd.g4) + "건 재심의 결과 회신", who: "기록물관리 전문가", when: d7, why: "공공기록물법 제35조 · 시행령 제26조" });
    }
    acts.push({ what: "공개 결정 기록물 공개 목록·열람 시스템 반영", who: "국가기록원 서비스 담당", when: d14, why: "공공기록물법 제35조" });
    acts.push({ what: "심의 결과 처리과 통보 및 기록관리기준표 반영", who: "기록물정책과", when: d14, why: "시행령 제25조" });
    acts.push({ what: "비공개 사유 미확인 건 G3 재심의 안건 상정", who: "간사 · 기록물관리 전문가", when: d30, why: "정보공개법 제9조 제1항" });
    var sc = briefingScheduleRows(list, today, 0);
    sc.future.slice(0, 6).forEach(function (e) {
      acts.push({
        what: e.o.name + " — " + e.s.doc.id + " " + e.s.doc.title + " (" + deadlineText(e.ms) + ")",
        who: "처리과 → 관할 기록관",
        when: ymdText(e.o.date), why: "공공기록물법 시행령 " + e.o.law
      });
    });
    var actRows = acts.map(function (a, i) {
      return "<tr><td class=c>" + (i + 1) + "</td><td>" + esc(a.what) + "</td><td class=c>" + esc(a.who) + "</td>" +
        "<td class=\"c nb\"><b>" + esc(a.when) + "</b></td><td class=s>" + esc(a.why) + "</td></tr>";
    }).join("");
    var actTable = "<table class=hl><thead><tr><th style='width:5%'>연번</th><th style='width:46%'>후속 조치 사항</th>" +
      "<th style='width:19%'>담당</th><th style='width:13%'>기한</th><th style='width:17%'>근거</th></tr></thead><tbody>" +
      actRows + "</tbody></table>";

    var summaryLine =
      "<table class=sumt>" +
      "<tr><td class=k>심의 대상</td><td class=c><b>" + n + "건</b></td><td class=k>공개·부분공개·비공개</td><td class=c><b>" +
        dd.v.open + " · " + dd.v.partial + " · " + dd.v.closed + "건</b></td>" +
      "<td class=k>이관 가능</td><td class=c><b>" + pass + "건</b></td><td class=k>보류</td><td class=c><b>" + hold + "건</b></td></tr>" +
      "<tr><td class=k>의결 안건</td><td class=c><b>" + agendas.length + "건</b></td>" +
      "<td class=k>가결</td><td class=c><b>" + agendas.filter(function (a) { return a.d.k === "ok"; }).length + "건</b></td>" +
      "<td class=k>조건부·보류</td><td class=c><b>" + agendas.filter(function (a) { return a.d.k !== "ok"; }).length + "건</b></td>" +
      "<td class=k>개인정보 탐지</td><td class=c><b>" + st.pii + "건</b></td></tr>" +
      "<tr><td class=k>처리 방식</td><td colspan=3>LIVE API " + st.live + "건 · 스냅숏 " + st.snap + "건 · 휴리스틱 " + st.heur + "건" +
        (filterLine() ? " · 필터 " + esc(filterLine()) : "") + "</td>" +
      "<td class=k>회의일</td><td colspan=3>" + esc(kstDate()) + " · " + esc(pc.hour + ":" + pc.minute) + " KST</td></tr>" +
      "</table>";

    return "<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>" +
      "<head><meta http-equiv='Content-Type' content='text/html; charset=utf-8'>" +
      "<meta name=ProgId content=Word.Document><meta name=Generator content='NARA-AI Prototype'>" +
      "<title>기록물 공개·이관 심의 회의록</title>" +
      "<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->" +
      "<!--[if gte mso 9]><xml><o:DocumentProperties><o:Title>기록물 공개·이관 심의 회의록</o:Title><o:Author>국가기록원 NARA-AI</o:Author></o:DocumentProperties></xml><![endif]-->" +
      "<style>" +
      "@page{size:A4;margin:20mm 18mm 18mm 20mm}" +
      "@page WordSection1{size:210.0mm 297.0mm;margin:20.0mm 18.0mm 18.0mm 20.0mm;mso-page-orientation:portrait}" +
      "div.WordSection1{page:WordSection1}" +
      "body{font-family:'맑은 고딕','Malgun Gothic',sans-serif;font-size:10.5pt;line-height:1.65;color:#111;margin:0}" +
      "table{border-collapse:collapse}" +
      ".org{text-align:center;font-size:17pt;font-weight:700;letter-spacing:6pt;margin:0 0 2mm}" +
      ".rule{border-top:2.5pt solid #1f3864;border-bottom:.6pt solid #1f3864;height:2.5mm;margin-bottom:6mm}" +
      "table.meta{width:100%;border-collapse:collapse;margin-bottom:5mm}" +
      "table.meta td{border:.6pt solid #777;padding:2mm 3mm;font-size:9.5pt;vertical-align:top}" +
      "table.meta td.k{background:#eef2f8;width:15%;font-weight:700}" +
      ".t{text-align:center;font-size:15pt;font-weight:700;margin:4mm 0 5mm}" +
      ".lead{font-size:9.5pt;margin:0 0 1.4mm;line-height:1.6}" +
      "h4{font-size:10.5pt;margin:6mm 0 2mm}" +
      "table.sumt{width:100%;border-collapse:collapse;font-size:8.8pt;margin-bottom:3mm}" +
      "table.sumt td{border:.6pt solid #999;padding:1.7mm 2mm;vertical-align:middle}" +
      "table.sumt td.k{background:#eef2f8;font-weight:700;white-space:nowrap}" +
      "table.mt{width:100%;border-collapse:collapse;font-size:8.4pt;margin:0 0 3mm;table-layout:fixed}" +
      "table.mt th{border:.6pt solid #555;background:#eef2f8;padding:1.4mm 1.2mm;font-weight:700;font-size:8pt;text-align:center}" +
      "table.mt td{border:.6pt solid #999;padding:1.4mm;vertical-align:top;word-break:keep-all;overflow-wrap:break-word}" +
      "table.two{width:100%;border-collapse:collapse;table-layout:fixed}" +
      "table.two>tbody>tr>td{border:0;padding:0 2mm 0 0}" +
      "table.hl{width:100%;border-collapse:collapse;font-size:8pt;margin:0 0 3mm;table-layout:fixed}" +
      "table.hl th{border:.6pt solid #555;background:#eef2f8;padding:1.4mm 1.2mm;font-weight:700;font-size:7.8pt;text-align:center}" +
      "table.hl td{border:.6pt solid #999;padding:1.3mm 1.4mm;vertical-align:top;word-break:keep-all;overflow-wrap:break-word}" +
      "table.hl tr{page-break-inside:avoid}" +
      "table.sig{width:100%;border-collapse:collapse;font-size:8.5pt;margin:2mm 0 4mm;table-layout:fixed}" +
      "table.sig th{border:.6pt solid #555;background:#eef2f8;padding:1.6mm;font-weight:700;text-align:center}" +
      "table.sig td{border:.6pt solid #777;padding:2mm;height:11mm;vertical-align:middle}" +
      "td.c{text-align:center}" +
      ".s{font-size:7.4pt;color:#555}" +
      ".nb{white-space:nowrap}" +
      ".st-ok b{color:#0b6b4f}" +
      ".st-warn b{color:#a3273a}" +
      ".st-hold b{color:#6b7280}" +
      ".vt-ok b{color:#0b6b4f}" +
      ".vt-warn b{color:#a3273a}" +
      ".vt-hold b{color:#6b7280}" +
      ".warn{font-size:8pt;color:#7a4b00;border:.6pt solid #c39a4a;background:#fdf6e8;padding:2.5mm;margin-top:5mm}" +
      ".signoff{text-align:center;font-size:10pt;margin:1.5mm 0}" +
      "table.approval{width:60mm;border-collapse:collapse;margin-left:auto;margin-top:4mm;font-size:8.5pt}" +
      "table.approval td{border:.6pt solid #555;padding:2mm;text-align:center;height:14mm;vertical-align:middle}" +
      "table.approval td.h{height:6mm;background:#eef2f8;font-weight:700}" +
      "</style></head><body><div class=WordSection1>" +
      "<p class=org>국가기록원</p><div class=rule></div>" +
      "<table class=meta>" +
      "<tr><td class=k>문서번호</td><td>" + esc(docNo) + "</td><td class=k>회의일시</td><td>" + esc(kstText()) + "</td></tr>" +
      "<tr><td class=k>회의명</td><td colspan=3>기록물 공개·이관 심의위원회 정기회의</td></tr>" +
      "<tr><td class=k>장소</td><td colspan=3>국가기록원 대회의실 (대면 · 원격 병행)</td></tr>" +
      "<tr><td class=k>심의 대상</td><td colspan=3>" + n + "건 · 공개 " + dd.v.open + "건 · 부분공개 " + dd.v.partial + "건 · 비공개 " + dd.v.closed + "건 · 이관 가능 " + pass + "건" +
        (filterLine() ? " · 필터 " + esc(filterLine()) : "") + "</td></tr>" +
      "<tr><td class=k>참석</td><td colspan=3>위원 5인(위원장 포함) · 간사 1인 — 성명·서명은 회의 당일 기재</td></tr>" +
      "<tr><td class=k>제목</td><td colspan=3>기록물 공개·이관 심의 회의록 (안건 · 심의 의결 요약 · 참석자 · 후속 조치 기한)</td></tr>" +
      "</table>" +
      "<p class=t>기록물 공개·이관 심의 회의록</p>" +
      "<p class=lead>1. 근거 : 공공기록물법 제19조(기록물의 관리) · 제35조(공개), 같은 법 시행령 제25조(기록관리기준표) · 제26조(보존기간) · 제32조(기록물의 이관) · 제40조(영구기록물관리기관 이관) · 제53조(보존가치 평가), 공공기관의 정보공개에 관한 법률 제9조 제1항, 개인정보 보호법 제21조</p>" +
      "<p class=lead>2. 기록물 공개·이관 심의위원회는 아래 " + n + "건의 기록물에 대한 공개여부·보존기간·이관 판정과 비공개 사유·비식별 범위를 심의하고 다음과 같이 의결한다.</p>" +
      "<h4>가. 심의 개요</h4>" + summaryLine +
      "<h4>나. 안건 및 의결</h4>" +
      "<p class=lead>심의 내용은 AI 판정 초안과 HITL 확정 상태를 기준으로 정리했으며, 최종 의결은 위원의 심의로 확정한다.</p>" + agendaTable +
      "<h4>다. 심의 의결 요약</h4>" + summaryTable +
      "<h4>라. 심의 대상 기록물</h4>" +
      "<p class=lead>G1~G4 열은 왼쪽부터 분류·비식별·공개·보존기간이며 ○ 승인 · △ 보완 요청 · － 미검토입니다. 개인정보 열은 탐지 건수만 적고 원문·마스킹 본문은 싣지 않습니다.</p>" + listTable +
      "<h4>마. 참석자</h4>" + attendTable +
      "<div style='page-break-inside:avoid'><h4>바. 후속 조치 기한</h4>" +
      "<p class=lead>기한은 회의일(" + esc(kstDate()) + ") 기준으로 산정했습니다. 법정 기한은 시행령 제26조⑤ 기산일 규칙에 따라 계산한 날짜이며, 기한이 지난 항목이 있으면 이행 여부를 먼저 확인해 주십시오.</p>" + actTable + "</div>" +
      "<div style='page-break-inside:avoid'><h4>사. 의결 확인</h4>" +
      "<p class=lead>위원은 안건별 의결 내용을 확인하고 아래에 서명한다. 보완·보류된 건은 사유와 재상정 기한을 함께 적는다.</p>" +
      "<table class=sig><tr><th style='width:9%'>구분</th><th style='width:25%'>소속</th><th style='width:22%'>직위</th><th style='width:14%'>성명</th><th style='width:20%'>서명</th><th style='width:10%'>일자</th></tr>" +
      "<tr><td class=c><b>위원장</b></td><td>국가기록원 기록관</td><td>기록관장</td><td></td><td></td><td></td></tr>" +
      "<tr><td class=c><b>위원</b></td><td>국가기록원 기록관</td><td>기록물관리 전문가</td><td></td><td></td><td></td></tr>" +
      "<tr><td class=c><b>위원</b></td><td>국가기록원 기록관</td><td>기록물관리 전문가</td><td></td><td></td><td></td></tr>" +
      "<tr><td class=c><b>위원</b></td><td>처리과</td><td>기록물관리 담당자</td><td></td><td></td><td></td></tr>" +
      "<tr><td class=c><b>위원</b></td><td>처리과</td><td>개인정보보호 담당자</td><td></td><td></td><td></td></tr>" +
      "<tr><td class=c><b>간사</b></td><td>국가기록원 기록물정책과</td><td>담당</td><td></td><td></td><td></td></tr></table>" +
      "<div class=warn>본 회의록은 NARA-AI 프로토타입의 시연 결과로 생성되었습니다. BRM 분류·개인정보 탐지·공개 판정·보존기간은 AI의 초안이며, 최종 의결은 심의위원회의 심의로 확정됩니다. 문서 본문·마스킹 본문·연락처 등 원문 개인정보는 담지 않고 탐지 건수만 기재했습니다(개인정보 보호법 제21조). 스냅숏·휴리스틱으로 표시된 항목은 API 연결 전 실측 스냅숏 또는 로컬 규칙으로 산출한 값입니다.</div>" +
      "<p class=s>붙임 1. 심의 대상 기록물 목록 2. 비공개 사유 × 보존기간 교차표 3. 이관·평가 일정 캘린더(.ics) 4. HITL 감사로그(.csv)</p>" +
      "<p class=signoff style='margin-top:8mm'>" + esc(kstDate()) + "</p>" +
      "<p class=signoff>기록물 공개·이관 심의위원회 위원장</p>" +
      "<p style='font-size:8pt;color:#555;margin-top:4mm'>끝.</p>" +
      "</div></body></html>";
  }

  function meetingFileName() { return "NARA-AI-심의회의록-" + kstStamp() + ".doc"; }

  function setMeetingStatus(msg, kind) {
    var el = $("dlMeetingStatus");
    if (!el) return;
    el.textContent = msg;
    el.className = "dl-status" + (kind ? " " + kind : "");
  }

  function downloadMeeting() {
    var list = visibleResults();
    if (!list.length) return;
    var f = buildDocBytes(meetingHtml());
    saveBlob(new Blob([f.bytes], { type: "application/msword;charset=utf-8" }), meetingFileName());
    var kb = (f.bytes.length / 1024).toFixed(1);
    /* 원문 개인정보 0건 검증 — 생성 문서에서 날짜·문서번호 표기를 걷어낸 뒤 주민번호·휴대전화·이메일·계좌번호 패턴을 다시 훑습니다.
       기록물 본문·마스킹 본문은 애초에 넣지 않으므로 남는 것은 탐지 건수뿐입니다. */
    var plain = f.text.replace(/<[^>]*>/g, " ")
      .replace(/\d{4}-\d{2}-\d{2}/g, " ")
      .replace(/\d{4}년\s*\d{1,2}월\s*\d{1,2}일/g, " ")
      .replace(/NARA-AI-[^\s<]+/g, " ");
    var piiHits = residualPii(plain);
    var gates = GATES.map(function (g) { var c = gateCount(list, g.id); return g.num + " " + (c.approved === list.length ? "통과" : "대기 " + (c.pending + c.revise)); }).join(" · ");
    setMeetingStatus("✓ 로컬 생성(외부 전송 0건) · " + list.length + "건 · 안건 " + meetAgenda().length + "건 · 원문 PII " + piiHits.length + "건 · " + kb + "KB · UTF-8 BOM " + (f.bom ? "확인" : "없음") +
      " · 깨진 문자 " + f.bad + "건 · UTF-8 " + (f.utf8 ? "검증 통과" : "검증 실패") + " · " + gates,
      f.bom && !f.bad && f.utf8 && !piiHits.length ? "ok" : "warn");
  }

  var AUDIT_SCHEMA = "nara-ai-hitl-audit-log/1.0";
  var AUDIT_REVIEWER = "기록물관리 전문가(체험)";
  var AUDIT_KIND = { approved: "승인", revise: "보완 요청" };

  function kstFullOf(d) {
    var p = {};
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false
    }).formatToParts(d).forEach(function (x) { p[x.type] = x.value; });
    if (p.hour === "24") p.hour = "00";
    return p.year + "-" + p.month + "-" + p.day + " " + p.hour + ":" + p.minute + ":" + p.second;
  }

  function auditDocs() {
    var ids = [];
    batch.order.forEach(function (id) { if (hitl.byDoc[id]) ids.push(id); });
    Object.keys(hitl.byDoc).forEach(function (id) { if (ids.indexOf(id) === -1) ids.push(id); });
    return ids.map(function (id) { return { id: id, state: hitl.byDoc[id] }; })
      .filter(function (x) { return x.state && x.state.log && x.state.log.length; });
  }

  function auditCount() {
    var n = 0;
    Object.keys(hitl.byDoc).forEach(function (id) {
      var st = hitl.byDoc[id];
      if (st && st.log) n += st.log.length;
    });
    return n;
  }

  function auditEntries() {
    var out = [];
    auditDocs().forEach(function (d) {
      var doc = docOf(d.id) || {};
      d.state.log.slice().sort(function (a, b) { return a.at - b.at; }).forEach(function (l) {
        out.push({
          seq: out.length + 1,
          docId: l.docId || d.id,
          docTitle: l.docTitle || doc.title || "",
          agency: l.docAgency || doc.agency || "",
          year: l.docYear != null ? l.docYear : (doc.year != null ? doc.year : ""),
          gate: l.gate.num,
          gateId: l.gate.id,
          gateName: l.gate.name,
          step: l.gate.step,
          law: l.gate.law,
          kind: l.kind,
          decision: AUDIT_KIND[l.kind] || l.kind,
          round: l.round || 0,
          reason: l.reason || "",
          detail: l.detail || "",
          atKst: kstFullOf(l.at),
          atIso: l.at.toISOString(),
          reviewer: AUDIT_REVIEWER
        });
      });
    });
    return out;
  }

  function auditCsvText(rows) {
    var head = ["순번", "문서ID", "문서제목", "생산기관", "생산연도", "게이트", "게이트명", "파이프라인단계", "관련법령",
      "결정", "재작업회차", "결정사유", "결정내용", "결정시각(KST)", "결정시각(ISO8601)", "검토자"];
    var lines = [head.map(csvCell).join(",")];
    rows.forEach(function (r) {
      lines.push([r.seq, r.docId, r.docTitle, r.agency, r.year, r.gate, r.gateName, r.step, r.law,
        r.decision, r.round, r.reason, r.detail, r.atKst, r.atIso, r.reviewer].map(csvCell).join(","));
    });
    return "\uFEFF" + lines.join("\r\n") + "\r\n";
  }

  function auditJson(rows) {
    var docs = [], idx = {}, summary = { documents: 0, decisions: rows.length, approved: 0, revise: 0, gates: {} };
    rows.forEach(function (r) {
      var d = idx[r.docId];
      if (!d) {
        d = idx[r.docId] = { doc_id: r.docId, title: r.docTitle, agency: r.agency, year: r.year, decisions: 0, gates: {} };
        docs.push(d);
      }
      d.decisions += 1;
      d.gates[r.gate] = {
        gate_id: r.gateId, name: r.gateName, step: r.step, law: r.law,
        decision: r.decision, decision_code: r.kind, round: r.round,
        reason: r.reason, detail: r.detail, at: r.atIso, at_kst: r.atKst
      };
      if (r.kind === "approved") summary.approved++; else summary.revise++;
      var g = summary.gates[r.gate] = summary.gates[r.gate] || { approved: 0, revise: 0 };
      if (r.kind === "approved") g.approved++; else g.revise++;
    });
    summary.documents = docs.length;
    return {
      schema: AUDIT_SCHEMA,
      kind: "HITL_AUDIT_TRAIL",
      title: "NARA-AI HITL 감사추적 로그",
      generated_by: "GitHub Pages 브라우저 체험 · 로컬 Blob 생성 · 외부 전송 0건",
      exported_at: new Date().toISOString(),
      exported_at_kst: kstFullOf(new Date()) + " (KST)",
      encoding: { csv: "UTF-8 with BOM", json: "UTF-8" },
      legal_note: "HITL 결정은 기록물관리 전문가가 수행하며, 이 로그는 화면 체험 세션의 결정 이력을 담습니다. 실제 운영에서는 승인자 서명·시스템 시각과 함께 감사 저장소에 남습니다.",
      summary: summary,
      documents: docs,
      entries: rows.map(function (r) {
        return {
          seq: r.seq, doc_id: r.docId, title: r.docTitle, agency: r.agency, year: r.year,
          gate: r.gate, gate_id: r.gateId, name: r.gateName, step: r.step, law: r.law,
          decision: r.decision, decision_code: r.kind, round: r.round,
          reason: r.reason, detail: r.detail, at: r.atIso, at_kst: r.atKst, reviewer: r.reviewer
        };
      })
    };
  }

  function syncAuditButtons() {
    var on = auditCount() > 0;
    ["dlAuditCsv", "dlAuditJson"].forEach(function (id) {
      var b = $(id);
      if (b) b.disabled = !on;
    });
  }

  function setAuditStatus(msg, kind) {
    var el = $("dlAuditStatus");
    if (!el) return;
    el.textContent = msg;
    el.className = "dl-status" + (kind ? " " + kind : "");
  }

  function downloadAuditCsv() {
    var rows = auditEntries();
    if (!rows.length) return;
    var csv = auditCsvText(rows);
    saveBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), "NARA-AI-HITL감사로그-" + kstStamp() + ".csv");
    setAuditStatus("✓ CSV 감사로그 " + rows.length + "건 · " + (new Blob([csv]).size / 1024).toFixed(1) + "KB · UTF-8 BOM " +
      (csv.charAt(0) === "\uFEFF" ? "확인" : "없음") + " · 로컬 생성(외부 전송 0건)", "ok");
  }

  function downloadAuditJson() {
    var rows = auditEntries();
    if (!rows.length) return;
    var data = auditJson(rows);
    var json = JSON.stringify(data, null, 2) + "\n";
    saveBlob(new Blob([json], { type: "application/json;charset=utf-8" }), "NARA-AI-HITL감사로그-" + kstStamp() + ".json");
    setAuditStatus("✓ JSON 감사로그 " + rows.length + "건 · 문서 " + data.documents.length + " · " +
      (new Blob([json]).size / 1024).toFixed(1) + "KB · UTF-8 · 로컬 생성(외부 전송 0건)", "ok");
  }

  function saveBlob(blob, name) {
    var a = document.createElement("a");
    var url = URL.createObjectURL(blob);
    a.href = url; a.download = name; a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  /* ══════════════════ 원클릭 공공기록 이관·심의 패키지 (.zip) ══════════════════
     이관 일정·심의 회의록·통합 브리핑·인수인계 매뉴얼·목록을 한 파일로 묶습니다.
     ZIP은 브라우저 안에서 직접 조립합니다(PKWARE APPNOTE 6.3.7) — 무압축(method 0),
     CRC-32 직접 계산, 파일명 UTF-8 플래그 0x0800. 외부 전송은 0B입니다. */
  var ZC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function zcCRC32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = ZC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function zcDos(d) {
    var y = d.getFullYear();
    if (y < 1980) y = 1980;
    return {
      time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
      date: ((y - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
    };
  }

  /* files: [{name:String, bytes:Uint8Array}] → Blob(application/zip) */
  function zipStore(files) {
    var parts = [], central = [], offset = 0;
    var dt = zcDos(new Date());
    files.forEach(function (f) {
      var name = new TextEncoder().encode(f.name);
      var data = f.bytes;
      var crc = zcCRC32(data);

      var lh = new Uint8Array(30 + name.length);
      var lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034B50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);       /* UTF-8 파일명 */
      lv.setUint16(8, 0, true);            /* method 0 store */
      lv.setUint16(10, dt.time, true);
      lv.setUint16(12, dt.date, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, name.length, true);
      lv.setUint16(28, 0, true);
      lh.set(name, 30);
      parts.push(lh, data);

      var cd = new Uint8Array(46 + name.length);
      var cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014B50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dt.time, true);
      cv.setUint16(14, dt.date, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cd.set(name, 46);
      central.push(cd);
      offset += lh.length + data.length;
    });
    var cdSize = central.reduce(function (a, c) { return a + c.length; }, 0);
    var eocd = new Uint8Array(22);
    var ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054B50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);
    return new Blob(parts.concat(central, [eocd]), { type: "application/zip" });
  }

  function utf8File(text, withBOM) {
    return new TextEncoder().encode((withBOM ? "\uFEFF" : "") + text);
  }

  function pkgIsEN() {
    return document.documentElement.getAttribute("data-lang") === "en";
  }

  function pkgGuide(names) {
    var en = pkgIsEN();
    var list = visibleResults();
    var ics = icsBuild(list);
    var wait = 0;
    list.forEach(function (r) {
      GATES.forEach(function (g) {
        var s = hitlStatusOf(r.doc.id, g.id);
        if (s === "pending" || s === "revise") wait++;
      });
    });
    var L = [];
    L.push(en ? "NARA-AI — public-records transfer & appraisal package"
              : "NARA-AI — 공공기록 이관·심의 통합 패키지");
    L.push("=================================================================");
    L.push((en ? "Generated   " : "생성        ") + kstText() + (en ? " · built in the browser · 0 B sent out" : " · 브라우저 안에서 생성 · 외부 전송 0B"));
    L.push((en ? "Documents   " : "대상        ") + list.length + (en ? " records · " : "건 · ") + ics.events + (en ? " schedule events · " : "건 일정 · ") + wait + (en ? " undecided G1–G4 items" : "건 미확정 G1~G4"));
    L.push((en ? "Basis       " : "근거        ") + (en ? "Public Records Act arts. 19, 35; Enforcement Decree arts. 26(5), 32(1), 40(1), 53(1)(2); Personal Information Protection Act art. 21" : "공공기록물법 제19조·제35조, 시행령 제26조⑤·제32조①·제40조①·제53조①②, 개인정보보호법 제21조"));
    L.push("");
    L.push(en ? "1. Files" : "1. 든 파일");
    names.forEach(function (n) { L.push("   " + n.name + "\n      " + n.note); });
    L.push("");
    if (!en) {
      L.push("2. 쓰는 순서");
      L.push("   가. 심의 회의록(.doc)으로 분류·비식별·공개·보존기간 의결 사항과 후속 기한을 확인합니다.");
      L.push("   나. 통합 브리핑(.doc)으로 공개여부와 제9조 제1항 사유×보존기간 교차표, 이관·평가 일정을 기관장 보고에 올립니다.");
      L.push("   다. 인수인계 매뉴얼(.doc)로 미확정 G1~G4 대기 건과 법정 기한을 인수자에게 넘기고 서명란을 받습니다.");
      L.push("   라. 이관 일정(.ics)을 기관 캘린더에 넣으면 기록관 이관·영구기록물관리기관 이관·평가 기한을 7일 전·1일 전에 알려 줍니다.");
      L.push("   마. 기록물 목록(.csv)은 인계 목록·감사 추적용으로 함께 보관합니다(UTF-8 BOM).");
      L.push("");
      L.push("3. 법정 기한");
      L.push("   - 기록관 이관   기산일(생산연도 다음 해 1월 1일)부터 2년 범위 내 — 시행령 제32조①");
      L.push("   - 영구기관 이관 보존기간 30년 이상은 기산일부터 5년 경과 다음 연도 — 시행령 제40조①");
      L.push("   - 보존가치 평가 보존기간 만료 시(준영구·영구는 70년·동종대량 50년) — 시행령 제53조①②");
      L.push("   - 이 패키지의 .ics에는 " + ics.events + "건의 일정이 들어 있고, 일정마다 7일 전·1일 전 알림이 붙습니다.");
      L.push("");
      L.push("4. 검증 정보");
      L.push("   - ZIP      무압축(store, method 0) · 파일명 UTF-8 플래그 0x0800 · CRC-32 기록");
      L.push("   - 텍스트   .txt·.csv·.doc는 UTF-8 BOM(EF BB BF)으로 시작 · U+FFFD 0건 · Word 호환 HTML(WordprocessingML 설정·A4)");
      L.push("   - 달력     .ics는 RFC 5545(UTF-8 · CRLF · 75옥텟 폴딩) — 규격상 BOM을 넣지 않았습니다");
      L.push("   - 외부 전송 0B — 모든 파일은 이 브라우저 안에서만 만들어졌습니다");
      L.push("   - AI의 판정은 초안입니다. 최종 결정은 기록물관리 전문가(인수자)가 합니다.");
      L.push("");
      L.push("5. English summary");
      L.push("   Transfer & appraisal package — review minutes, disclosure/transfer briefing, handover manual");
      L.push("   (.doc), a statutory schedule calendar (.ics) with 7-day and 1-day alerts, and the record list");
      L.push("   (.csv). Deadlines follow the Public Records Act (transfer to the records centre, transfer of");
      L.push("   30-year records to the permanent archive, and appraisal) and everything is built in the browser.");
    } else {
      L.push("2. How to use");
      L.push("   a. Check the decisions on classification, redaction, disclosure and retention, with follow-up");
      L.push("      deadlines, in the review minutes (.doc).");
      L.push("   b. Take the disclosure × retention cross-tab, the evidence per Article 9(1) ground and the transfer");
      L.push("      and appraisal schedule to the head of the institution with the briefing (.doc).");
      L.push("   c. Hand over the undecided G1–G4 items and statutory deadlines to the successor with the handover");
      L.push("      manual (.doc) and collect the signatures.");
      L.push("   d. Import the schedule (.ics) into the institution calendar for alerts 7 days and 1 day before each");
      L.push("      transfer and appraisal deadline.");
      L.push("   e. Keep the record list (.csv, UTF-8 BOM) as the handover list and audit trail.");
      L.push("");
      L.push("3. Statutory deadlines");
      L.push("   - Transfer to the records centre: within 2 years of the base date (1 Jan of the year after creation)");
      L.push("     — Enforcement Decree art. 32(1)"
      );
      L.push("   - Transfer to the permanent archive: records kept 30 years or more, 5 years after the base date");
      L.push("     — art. 40(1)");
      L.push("   - Appraisal: when the retention period expires (70 years, or 50 for homogeneous bulk records)");
      L.push("     — art. 53");
      L.push("   - The .ics carries " + ics.events + " events, each with a 7-day and a 1-day alert.");
      L.push("");
      L.push("4. Verification");
      L.push("   - ZIP       stored (method 0) · UTF-8 file-name flag 0x0800 · CRC-32 recorded");
      L.push("   - Text      .txt, .csv and .doc start with a UTF-8 BOM · 0 U+FFFD · Word-compatible HTML (A4)");
      L.push("   - Calendar  .ics is RFC 5545 (UTF-8, CRLF, 75-octet folding) and carries no BOM by the standard");
      L.push("   - Sent out  0 B — every file was built in this browser");
      L.push("   - AI decisions are drafts; the records officer (successor) makes the final decision.");
      L.push("");
      L.push("5. 한국어 요약");
      L.push("   심의 회의록 · 공개·이관 통합 브리핑 · 인수인계 매뉴얼(.doc), 법정 일정 캘린더(.ics, 7일·1일 전 알림),");
      L.push("   기록물 목록(.csv)을 한 파일로 묶었습니다. 기본 기한은 공공기록물법 시행령 제32조·제40조·제53조를 따르며,");
      L.push("   모든 파일은 브라우저 안에서만 생성되었습니다.");
    }
    L.push("");
    L.push("NARA-AI · https://nara-ai-project.archives.ai.kr/");
    return L.join("\r\n") + "\r\n";
  }

  function buildPackage() {
    var en = pkgIsEN();
    var ts = kstStamp();
    var list = visibleResults();
    var ics = icsBuild(list);
    var notes = en ? [
      "This guide — contents, order of use, deadlines, verification",
      "Statutory transfer and appraisal schedule (7-day and 1-day alerts)",
      "Review minutes — decisions, grounds, follow-up deadlines",
      "Disclosure and transfer briefing on one A4 sheet",
      "Handover manual — undecided G1–G4 items, deadlines, signatures",
      "Record list (UTF-8 BOM, Excel-ready)"
    ] : [
      "이 안내문 — 구성·쓰는 순서·법정 기한·검증 정보",
      "기록관 이관·영구기관 이관·보존가치 평가 일정 (7일·1일 전 알림)",
      "심의 회의록 — 의결·사유·후속 기한",
      "공개·이관 통합 브리핑 (A4 1장)",
      "처리과 인수인계 매뉴얼 — 미확정 G1~G4·법정 기한·서명란",
      "기록물 목록 (UTF-8 BOM · Excel 한글 호환)"
    ];
    var files = [
      { name: "00-안내.txt", bytes: null, note: notes[0] },
      { name: (en ? "01-transfer-schedule-" : "01-이관-일정-") + ts + ".ics", bytes: new TextEncoder().encode(ics.text), note: notes[1] },
      { name: (en ? "02-review-minutes-" : "02-심의-회의록-") + ts + ".doc", bytes: buildDocBytes(meetingHtml()).bytes, note: notes[2] },
      { name: (en ? "03-disclosure-transfer-briefing-" : "03-공개-이관-통합-브리핑-") + ts + ".doc", bytes: buildDocBytes(briefingHtml()).bytes, note: notes[3] },
      { name: (en ? "04-handover-manual-" : "04-처리과-인수인계-매뉴얼-") + ts + ".doc", bytes: buildDocBytes(handoverHtml()).bytes, note: notes[4] },
      { name: (en ? "05-record-list-" : "05-기록물-목록-") + ts + ".csv", bytes: new TextEncoder().encode(csvTextOf()), note: notes[5] }
    ];
    files[0].bytes = utf8File(pkgGuide(files.map(function (f) { return { name: f.name, note: f.note }; })), true);
    return { files: files, events: ics.events, docs: list.length };
  }

  function packageFileName() {
    return (pkgIsEN() ? "NARA-AI_transfer-package_" : "NARA-AI_이관-심의-패키지_") + kstStamp() + ".zip";
  }

  function setPackageStatus(msg, kind) {
    var el = $("dlPackageStatus");
    if (!el) return;
    el.textContent = msg;
    el.className = "dl-status" + (kind ? " " + kind : "");
  }

  function downloadPackage() {
    var list = visibleResults();
    if (!list.length) return;
    try {
      var pack = buildPackage();
      var blob = zipStore(pack.files);
      var kb = (blob.size / 1024).toFixed(1);
      saveBlob(blob, packageFileName());
      var en = pkgIsEN();
      setPackageStatus(en
        ? "✓ Package with " + pack.files.length + " files · " + kb + "KB · stored (uncompressed) · UTF-8 file-name flag 0x0800 · " + pack.events + " schedule events · " + pack.docs + " records · 0 B sent out"
        : "✓ 통합 패키지 " + pack.files.length + "개 파일 · " + kb + "KB · 무압축(store) · 파일명 UTF-8 플래그 0x0800 · 일정 " + pack.events + "건 · 기록물 " + pack.docs + "건 · 외부 전송 0건", "ok");
    } catch (err) {
      setPackageStatus((pkgIsEN() ? "Could not build the package — " : "패키지를 만들지 못했습니다 — ") + (err && err.message ? err.message : err), "warn");
    }
  }

  /* ══════════════════ HITL 게이트 ══════════════════ */
  var GATES = [
    {
      id: "classify", num: "G1", step: "STEP 05 · 분류", name: "분류 확정", law: "공공기록물법 제19조 · 시행령 제25조",
      agent: "BRM 분류 에이전트",
      ask: "이 BRM 경로로 분류를 확정할까요?",
      checks: [
        "상위 후보와 근거 키워드가 문서 실제 맥락과 맞는지 확인합니다.",
        "기관 이관 이력·유사 기록물 분류와 충돌하지 않는지 봅니다.",
        "확정하면 분류 이력이 감사 추적으로 남고, 단위과제·보존기간은 기록관리기준표(시행령 제25조)에 반영됩니다."
      ],
      reasons: ["상위 후보가 더 적합", "근거 키워드 약함", "기관 이관 이력 반영 필요", "유사 기록물과 불일치"]
    },
    {
      id: "pii", num: "G2", step: "STEP 07 · 비밀해제", name: "개인정보 비식별 승인", law: "공공기록물법 제35조 · 개인정보보호법 제21조",
      agent: "비밀해제 심사 에이전트",
      ask: "탐지된 개인정보를 이 범위로 비식별 처리할까요?",
      checks: [
        "탐지 유형과 마스킹 범위가 적절한지 확인합니다.",
        "정형 패턴에 걸리지 않는 성명·주소·직위 등 비정형 정보가 없는지 봅니다.",
        "가명처리·부분 마스킹으로 대체할지 결정합니다."
      ],
      reasons: ["과잉 마스킹", "탐지 누락 의심", "가명처리로 대체", "마스킹 범위 조정"]
    },
    {
      id: "disclosure", num: "G3", step: "STEP 07 · 공개 심사", name: "공개여부 확정", law: "공공기록물법 제35조",
      agent: "공개 심사 에이전트",
      ask: "AI 추천과 같은 공개 판정으로 확정할까요?",
      checks: [
        "생산 후 30년 경과 여부와 공개 원칙 적용을 확인합니다.",
        "제3자 정보·법령상 비공개 사유(제35조제3항 단서)가 있는지 봅니다.",
        "부분공개 시 비공개로 남길 부분을 특정합니다."
      ],
      reasons: ["제3자 정보 포함", "법령상 비공개 사유", "개인정보 보호 필요", "공개 범위 축소"]
    },
    {
      id: "retention", num: "G4", step: "STEP 10 · 보존", name: "보존기간 확정", law: "공공기록물법 시행령 제26조 · 별표 1",
      agent: "보존기간 산정 에이전트",
      ask: "제안된 보존기간으로 확정할까요?",
      checks: [
        "기록물 유형별 법정 보존기간과 업무 증빙 필요성을 확인합니다.",
        "준영구·영구 대상 여부와 평가심의회 심의 대상을 봅니다.",
        "변경 시 사유와 근거를 함께 기록합니다."
      ],
      reasons: ["업무 증빙 필요", "법정 보존기간 미확인", "이력 관리 필요", "평가심의회 회부"]
    }
  ];
  var RETENTION_OPTS = ["영구", "준영구", "30년", "10년", "5년", "3년", "1년"];

  var hitl = {
    docId: PRESETS[0].id,
    gateId: "classify",
    byDoc: {}
  };

  function newDocState() {
    var s = { gates: {}, log: [] };
    GATES.forEach(function (g) { s.gates[g.id] = { status: "pending", reason: "", choice: null, masks: null, reviseCount: 0 }; });
    return s;
  }
  function docState() {
    if (!hitl.byDoc[hitl.docId]) hitl.byDoc[hitl.docId] = newDocState();
    return hitl.byDoc[hitl.docId];
  }

  function hitlDocList() {
    var list = batch.docs.map(function (d) { return { id: d.id, title: d.title }; });
    return list.length ? list : PRESETS.map(function (p) { return { id: p.id, title: p.title }; });
  }

  function syncHitlDocs() {
    var sel = $("hitlDoc");
    if (!sel) return;
    var list = hitlDocList();
    var keep = hitl.docId;
    sel.innerHTML = list.map(function (d) {  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — esc(d.id)·esc(d.title)만
      return '<option value="' + esc(d.id) + '"' + (d.id === keep ? " selected" : "") + ">" + esc(d.title) + "</option>";
    }).join("");
    if (!list.some(function (d) { return d.id === keep; }) && list.length) {
      hitl.docId = list[0].id;
      sel.value = hitl.docId;
    }
  }

  function docOf(id) {
    return batch.docs.filter(function (d) { return d.id === id; })[0] || PRESETS.filter(function (p) { return p.id === id; })[0] || PRESETS[0];
  }

  /* 게이트가 참조할 문서 데이터: 일괄 처리 결과 → 내장 스냅숏 → 로컬 계산 */
  function gateData(id) {
    var res = batch.results[id];
    if (res) return res;
    var doc = docOf(id);
    var snap = SNAP[id];
    if (snap) {
      var pii = normPii(snap.pii);
      return {
        doc: doc, brm: normBrm(snap.classify), pii: pii, red: alignRed(normRed(snap.redaction), pii),
        src: { brm: "snap", pii: "snap", red: "snap" }, ms: {}, at: null, live: false
      };
    }
    var lp = localPii(doc.content);
    return { doc: doc, brm: null, pii: lp, red: localVerdict(doc, lp), src: { brm: "none", pii: "heur", red: "heur" }, ms: {}, at: null, live: false };
  }

  function defaultRetention(data) {
    if (data.brm) return retentionFor(data.brm.name, data.brm.path).label;
    if (Number(data.doc.years) >= 30) return "30년";
    return "10년";
  }

  function gateSummary(g, data) {
    if (g.id === "classify") return data.brm ? data.brm.name : "BRM 경로 없음";
    if (g.id === "pii") return data.pii && data.pii.count ? data.pii.count + "건 · " + data.pii.types.map(function (x) { return x.name; }).join(" · ") : "탐지 없음";
    if (g.id === "disclosure") return data.red ? "AI 추천 " + data.red.verdict.label : "판정 없음";
    return "AI 제안 " + defaultRetention(data);
  }

  function renderGateCards() {
    var box = $("gateGrid");
    if (!box) return;
    var data = gateData(hitl.docId);
    var st = docState();
    box.innerHTML = GATES.map(function (g) {  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — esc(g.step·name)·esc(gateSummary)만
      var s = st.gates[g.id];
      var stateTxt = s.status === "approved" ? "승인" : (s.status === "revise" ? "보완 요청" : "대기");
      return '<button class="gate-card" type="button" role="button" data-gate="' + g.id + '" aria-pressed="' + (hitl.gateId === g.id ? "true" : "false") + '" data-state="' + s.status + '">' +
        '<span class="gc-state">' + stateTxt + "</span>" +
        '<span class="gc-top"><span class="gc-num">' + g.num + "</span><span class=\"gc-step\">" + esc(g.step) + "</span></span>" +
        "<b>" + esc(g.name) + "</b>" +
        '<span class="gc-ai">' + esc(gateSummary(g, data)) + "</span>" +
        "</button>";
    }).join("");
    var ok = GATES.filter(function (g) { return st.gates[g.id].status === "approved"; }).length;
    var rev = GATES.filter(function (g) { return st.gates[g.id].status === "revise"; }).length;
    var cnt = $("hitlCount");
    if (cnt) cnt.textContent = ok + " / 4 승인" + (rev ? " · 보완 " + rev + "건" : "");
    var segs = $$("#hitlSegs i");
    GATES.forEach(function (g, i) {
      if (!segs[i]) return;
      segs[i].className = st.gates[g.id].status === "approved" ? "ok" : (st.gates[g.id].status === "revise" ? "rev" : "");
    });
    var banner = $("hitlBanner");
    if (banner) banner.className = "hitl-banner" + (ok === 4 ? " on" : "");
  }

  function renderGateDetail() {
    var box = $("gateDetail");
    if (!box) return;
    var g = GATES.filter(function (x) { return x.id === hitl.gateId; })[0];
    var data = gateData(hitl.docId);
    var st = docState();
    var s = st.gates[g.id];
    var left = "", right = "";
    var extra = "";

    if (g.id === "classify") {
      var brm = data.brm;
      if (!brm) {
        left = '<p class="ask">BRM 분류 결과가 없습니다.</p><p>라이브 API가 연결되면 17,634개 노드 사전으로 분류한 경로가 이 자리에 표시됩니다. 지금은 분류를 확정할 수 없으므로 <b>보완 요청</b>으로 재분류를 지시해 보세요.</p>';
      } else {
        left = '<p class="ask">' + esc(g.ask) + "</p>" +
          '<div class="gd-path">' + brm.path.map(function (p, i) {
            return "<span>" + esc(p) + "</span>" + (i < brm.path.length - 1 ? '<span style="border:none;background:none;padding:0 1px;color:#4d5f7a">›</span>' : "");
          }).join("") + "</div>" +
          '<div class="gd-meta"><span class="tag blue">' + esc(brm.level || "—") + "</span>" +
          '<span class="tag">신뢰도 ' + pct(brm.confidence) + "</span>" +
          (brm.keywords.length ? '<span class="tag">근거 ' + brm.keywords.length + "개 키워드</span>" : "") + "</div>" +
          (brm.keywords.length ? '<p style="margin-top:8px;font-size:11px;color:var(--dim)">' + brm.keywords.slice(0, 6).map(function (k) { return '<span class="kw">' + esc(k) + "</span>"; }).join("") + "</p>" : "");
        if (brm.alts.length > 1) {
          extra = '<div class="alt-pick" role="radiogroup" aria-label="분류 후보 선택">' + brm.alts.map(function (a, i) {
            var sel = (s.choice == null ? 0 : s.choice) === i;
            return '<label class="' + (sel ? "sel" : "") + '"><input type="radio" name="gdPath" value="' + i + '"' + (sel ? " checked" : "") + ">" +
              "<span><b>후보 " + esc(a.rank) + "</b> · " + esc(a.name) + " (" + esc(a.level || "—") + ", 신뢰도 " + pct(a.confidence) + ")<br>" +
              '<span style="font-size:10.5px;color:var(--dim)">' + esc((a.path || []).join(" › ")) + "</span></span></label>";
          }).join("") + "</div>";
        }
      }
      right = '<h4>확인 필요</h4><ul>' + g.checks.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul>" +
        (brm ? '<p style="margin-top:9px;font-size:10.5px;color:var(--dim)">BRM 사전 매칭 ' + esc(brm.total ? Number(brm.total).toLocaleString("ko-KR") : "—") + "건 중 상위 4건을 표시합니다. 다른 후보를 지정하면 그 경로로 확정됩니다.</p>" : "");
    }

    if (g.id === "pii") {
      var pii = data.pii || { count: 0, types: [], masked: "" };
      var masks = s.masks || (pii.types.map(function () { return true; }));
      left = '<p class="ask">' + esc(g.ask) + "</p>" +
        (pii.count ? '<div class="pii-checks">' + pii.types.map(function (x, i) {
          return '<label><input type="checkbox" data-mask="' + i + '"' + (masks[i] !== false ? " checked" : "") + ">" +
            "<span>" + esc(x.name) + " · " + esc(x.severity) + "</span><code>" + esc(x.masked) + "</code></label>";
        }).join("") + "</div>" +
          '<div class="gd-box" style="margin-top:9px"><h4>마스킹 미리보기</h4><p class="masked-mini" style="font-family:var(--mono);font-size:10.5px;line-height:1.8">' + esc(pii.masked) + "</p></div>"
          : '<p style="font-size:12.5px">이 문서에서는 정형 개인정보가 탐지되지 않았습니다. 비정형 정보(성명·주소·직위)가 없는지 직접 확인한 뒤 승인해 주세요.</p>') +
        (pii.removed ? '<p style="margin-top:8px;font-size:10.5px;color:var(--dim)">동일 문자열이 여러 유형 패턴에 걸려 중복 집계된 ' + pii.removed + "건은 대표 유형으로 정리했습니다.</p>" : "");
      right = '<h4>확인 필요</h4><ul>' + g.checks.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul>";
    }

    if (g.id === "disclosure") {
      var red = data.red;
      var cur = s.choice == null && red ? red.verdict.key : (s.choice || (red ? red.verdict.key : "closed"));
      left = '<p class="ask">' + esc(g.ask) + "</p>" +
        (red ? '<div class="gd-meta"><span class="verdict ' + red.verdict.key + '">AI 추천 · ' + red.verdict.label + "</span>" +
          (red.confidence != null ? '<span class="tag">신뢰도 ' + pct(red.confidence) + "</span>" : "") + "</div>" +
          '<p style="margin-top:9px">' + esc(red.reasoning || "—") + "</p>" +
          '<p style="margin-top:6px;font-size:10.5px;color:var(--dim)">' + esc(red.legal || "") + "</p>"
          : '<p style="font-size:12.5px">공개 판정 데이터를 불러오지 못했습니다.</p>') +
        '<div class="opt-row" role="radiogroup" aria-label="공개 판정">' + ["open", "partial", "closed"].map(function (k) {
          var v = VERDICT[k];
          var sel = cur === k;
          return '<label class="' + (sel ? "sel" : "") + '"><input type="radio" name="gdVerdict" value="' + k + '"' + (sel ? " checked" : "") + ">" +
            "<span>" + v.label + (red && red.verdict.key === k ? ' <span class="tag mint" style="margin-left:6px">AI 추천</span>' : "") + "</span></label>";
        }).join("") + "</div>";
      right = '<h4>확인 필요</h4><ul>' + g.checks.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul>" +
        (red && red.concerns && red.concerns.length ? '<p style="margin-top:8px;font-size:11px;color:var(--amber)">보안 우려: ' + esc(red.concerns.join(", ")) + "</p>" : "");
    }

    if (g.id === "retention") {
      var def = defaultRetention(data);
      var rcur = s.choice || def;
      left = '<p class="ask">' + esc(g.ask) + "</p>" +
        '<div class="gd-meta"><span class="tag amber">AI 제안 · ' + esc(def) + "</span>" +
        '<span class="tag">' + esc(data.doc.agency || "—") + "</span>" +
        '<span class="tag">' + esc(data.doc.year) + "년 생산</span></div>" +
        '<p style="margin-top:9px">분류 경로와 업무 성격을 기준으로 제안했습니다. 준영구 이상은 평가심의회 심의 대상입니다.</p>' +
        '<div class="opt-row" role="radiogroup" aria-label="보존기간">' + RETENTION_OPTS.map(function (o) {
          return '<label class="' + (rcur === o ? "sel" : "") + '"><input type="radio" name="gdRet" value="' + esc(o) + '"' + (rcur === o ? " checked" : "") + "><span>" + esc(o) + (o === def ? '<span class="tag amber" style="margin-left:6px">AI 제안</span>' : "") + "</span></label>";
        }).join("") + "</div>";
      right = '<h4>확인 필요</h4><ul>' + g.checks.map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul>";
    }

    var stateLine = "";
    if (s.status === "approved") {
      stateLine = '<div class="gd-state" style="color:#a9f0da">✓ <b>승인 완료</b> · ' + esc(decisionDetail(g.id, s, data)) + (s.reason ? " · 사유: " + esc(s.reason) : "") + "</div>";
    } else if (s.status === "revise") {
      stateLine = '<div class="gd-state" style="color:#ffc9d0">↩<b>보완 요청 ' + (s.reviseCount ? "(" + s.reviseCount + "회차)" : "") + "</b> · 사유: " + esc(s.reason || "—") +
        "<br><span style=\"color:var(--dim)\">에이전트가 사유를 반영해 다시 올립니다. 재작업 결과를 확인한 뒤 아래에서 승인할 수 있습니다.</span></div>";
    }

    box.innerHTML =  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — esc(g.name·agent·step·law·s.reason·r)와 숫자 g.num만
      '<div class="gd-head"><div><h3>' + g.num + ". " + esc(g.name) + '</h3><div class="gd-sub">' + esc(g.agent) + " · " + esc(g.step) + " · 대상: " + esc(data.doc.title) + '</div></div><span class="gd-law">' + esc(g.law) + "</span></div>" +
      '<div class="gd-grid"><div class="gd-box">' + left + "</div><div class=\"gd-box\">" + right + "</div></div>" +
      extra +
      '<div class="gd-decide">' +
      '<div class="field"><label for="gdReason">결정 사유 (보완 요청 시 필수)</label><textarea id="gdReason" maxlength="300" placeholder="예: 상위 후보 2번이 문서 맥락에 더 맞습니다.">' + esc(s.reason || "") + "</textarea></div>" +
      '<div class="chips">' + g.reasons.map(function (r) { return '<button class="chip-r" type="button" data-reason="' + esc(r) + '">' + esc(r) + "</button>"; }).join("") + "</div>" +
      '<div class="decide-row" style="margin-top:11px">' +
      '<button class="btn btn-approve" type="button" id="gdApprove">' + (s.status === "revise" ? "재작업 결과 승인" : "승인") + "</button>" +
      '<button class="btn btn-revise" type="button" id="gdRevise">보완 요청</button>' +
      '<button class="btn btn-ghost btn-sm" type="button" id="gdNext">다음 게이트 →</button>' +
      "</div>" + stateLine + "</div>";

    bindGateDetail(g, data);
  }

  function decisionDetail(gid, s, data) {
    if (gid === "classify") {
      var brm = data.brm;
      if (!brm) return "분류 없음";
      var idx = s.choice == null ? 0 : s.choice;
      var a = brm.alts[idx] || { name: brm.name, level: brm.level };
      return a.name + " (" + (a.level || brm.level || "—") + ") 확정";
    }
    if (gid === "pii") {
      if (data.pii && data.pii.count === 0) return "탐지 없음 확인";
      var n = (s.masks || []).filter(Boolean).length;
      return s.masks ? n + "종 비식별 반영" : (data.pii && data.pii.count ? data.pii.count + "종 비식별 반영" : "탐지 없음 확인");
    }
    if (gid === "disclosure") return (VERDICT[s.choice] ? VERDICT[s.choice].label : "—") + " 확정";
    return (s.choice || "—") + " 확정";
  }

  function bindGateDetail(g, data) {
    var textarea = $("gdReason");
    if (textarea) {
      textarea.addEventListener("input", function () { docState().gates[g.id].reason = textarea.value; });
    }
    $$(".chip-r", $("gateDetail")).forEach(function (b) {
      b.addEventListener("click", function () {
        var st = docState().gates[g.id];
        st.reason = (st.reason ? st.reason + " / " : "") + b.dataset.reason;
        if (textarea) { textarea.value = st.reason; textarea.focus(); }
      });
    });
    $$('input[name="gdPath"]', $("gateDetail")).forEach(function (r) {
      r.addEventListener("change", function () {
        var st = docState().gates[g.id];
        st.choice = Number(r.value);
        markSelected("gdPath");
      });
    });
    $$('input[name="gdVerdict"]', $("gateDetail")).forEach(function (r) {
      r.addEventListener("change", function () {
        docState().gates[g.id].choice = r.value;
        markSelected("gdVerdict");
      });
    });
    $$('input[name="gdRet"]', $("gateDetail")).forEach(function (r) {
      r.addEventListener("change", function () {
        docState().gates[g.id].choice = r.value;
        markSelected("gdRet");
      });
    });
    $$('input[data-mask]', $("gateDetail")).forEach(function (c) {
      c.addEventListener("change", function () {
        var st = docState().gates[g.id];
        if (!st.masks) st.masks = data.pii.types.map(function () { return true; });
        st.masks[Number(c.dataset.mask)] = c.checked;
      });
    });
    var ap = $("gdApprove");
    if (ap) ap.addEventListener("click", function () { decide("approved", g, data); });
    var rv = $("gdRevise");
    if (rv) rv.addEventListener("click", function () { decide("revise", g, data); });
    var nx = $("gdNext");
    if (nx) nx.addEventListener("click", function () {
      var i = GATES.findIndex(function (x) { return x.id === g.id; });
      hitl.gateId = GATES[(i + 1) % GATES.length].id;
      renderGateCards(); renderGateDetail();
      var det = $("gateDetail");
      if (det) det.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  }

  function markSelected(name) {
    $$('input[name="' + name + '"]').forEach(function (r) {
      var lab = r.closest("label");
      if (lab) lab.classList.toggle("sel", r.checked);
    });
  }

  function decide(kind, g, data) {
    var st = docState();
    var s = st.gates[g.id];
    var reasonEl = $("gdReason");
    var reason = (reasonEl ? reasonEl.value : s.reason || "").trim();
    if (kind === "revise" && !reason) {
      if (reasonEl) { reasonEl.focus(); reasonEl.style.borderColor = "rgba(255,122,138,.8)"; }
      return;
    }
    if (kind === "approved") {
      if (g.id === "classify") {
        if (s.choice == null) s.choice = 0;
      }
      if (g.id === "pii") {
        if (!s.masks) s.masks = (data.pii && data.pii.types ? data.pii.types.map(function () { return true; }) : []);
      }
      if (g.id === "disclosure" && s.choice == null) {
        s.choice = data.red ? data.red.verdict.key : "closed";
      }
      if (g.id === "retention" && s.choice == null) s.choice = defaultRetention(data);
    }
    s.status = kind;
    if (kind === "revise") s.reviseCount = (s.reviseCount || 0) + 1;
    s.reason = reason;

    st.log.unshift({
      at: new Date(), gate: g, kind: kind, reason: reason,
      round: s.reviseCount || 0,
      docId: hitl.docId, docTitle: data.doc.title, docAgency: data.doc.agency, docYear: data.doc.year,
      detail: kind === "approved" ? decisionDetail(g.id, s, data) : "재작업 요청"
    });
    renderGateCards();
    renderGateDetail();
    renderAudit();
    syncAuditButtons();
    renderResults();
  }

  function renderAudit() {
    var ol = $("auditLog");
    if (!ol) return;
    var st = docState();
    if (!st.log.length) {
      ol.innerHTML = '<li class="log-empty">아직 결정이 없습니다. 게이트에서 승인 또는 보완 요청을 누르면 시각·게이트·사유가 이 로그에 남습니다.</li>';
      return;
    }
    ol.innerHTML = st.log.map(function (l) {  // nextsast:ignore KR-GOV-KISA-1-04-XSS-001 — hhmmss(l.at)·esc(l.gate.num+name·l.detail·l.reason)만
      return '<li class="' + (l.kind === "approved" ? "approve" : "revise") + '">' +
        "<time>" + hhmmss(l.at) + "</time>" +
        "<b>" + esc(l.gate.num + " " + l.gate.name) + "</b>" +
        '<span class="lg-dec">' + (l.kind === "approved" ? "승인" : "보완 요청") + "</span>" +
        "<p>" + esc(l.detail) + (l.reason ? " · " + esc(l.reason) : "") + " · 기록물관리 전문가(체험)</p>" +
        "</li>";
    }).join("");
  }

  /* ══════════════════ 초기화 · 바인딩 ══════════════════ */
  function bindBatch() {
    var docsBox = $("batchDocs");
    if (docsBox) {
      docsBox.addEventListener("click", function (e) {
        var del = e.target.closest("[data-del]");
        if (del) {
          e.stopPropagation();
          var id = del.dataset.del;
          batch.docs = batch.docs.filter(function (d) { return d.id !== id; });
          delete batch.results[id];
          batch.order = batch.order.filter(function (x) { return x !== id; });
          renderDocs(); renderResults(); syncHitlDocs();
          return;
        }
        var item = e.target.closest(".doc-item");
        if (item) toggleDoc(item.dataset.id);
      });
      docsBox.addEventListener("keydown", function (e) {
        if (e.key !== " " && e.key !== "Enter") return;
        var item = e.target.closest(".doc-item");
        if (!item) return;
        e.preventDefault();
        toggleDoc(item.dataset.id);
      });
    }
    var run = $("batchRun");
    if (run) run.addEventListener("click", runBatch);

    var reset = $("batchReset");
    if (reset) reset.addEventListener("click", function () {
      batch.results = {};
      batch.order = PRESETS.map(function (p) { return p.id; });
      batch.docs = PRESETS.map(function (p) { return Object.assign({}, p, { checked: true, preset: true }); });
      renderDocs(); renderResults(); syncHitlDocs();
      progress(false, 0, 0, "");
      setBatchMode("live", "라이브 API 연결됨");
      health().then(function (h) { setBatchMode("live", "라이브 API 연결됨 · v" + (h.version || "—")); },
        function () { setBatchMode("warn", "오프라인 · 내장 실측 스냅숏 사용 가능"); });
    });

    var addBtn = $("addDoc");
    if (addBtn) addBtn.addEventListener("click", function () {
      var t = $("newTitle").value.trim();
      var a = $("newAgency").value.trim();
      var y = parseInt($("newYear").value, 10);
      var c = $("newContent").value.trim();
      if (!c) { $("newContent").focus(); return; }
      batch.customSeq++;
      var id = "U-" + pad2(batch.customSeq);
      var cy = y ? new Date().getFullYear() - y : 0;
      batch.docs.push({
        id: id, title: t || "직접 입력 문서 " + batch.customSeq, agency: a || "기관 미입력",
        year: y || "—", years: cy < 0 ? 0 : cy, content: c, checked: true, preset: false
      });
      $("newTitle").value = ""; $("newAgency").value = ""; $("newYear").value = ""; $("newContent").value = "";
      renderDocs();
      var det = $("addDocBox");
      if (det) det.open = false;
    });

    var csv = $("dlCsv"); if (csv) csv.addEventListener("click", downloadCsv);
    var smy = $("dlSummary"); if (smy) smy.addEventListener("click", downloadSummary);
    var doc = $("dlDoc"); if (doc) doc.addEventListener("click", downloadDoc);
    var ckd = $("dlChecklist"); if (ckd) ckd.addEventListener("click", downloadChecklist);
    var ics = $("dlIcs"); if (ics) ics.addEventListener("click", downloadIcs);
    var brf = $("dlBrief"); if (brf) brf.addEventListener("click", downloadBriefing);
    var brf1 = $("dlBrief1"); if (brf1) brf1.addEventListener("click", downloadOnePager);
    var hnd = $("dlHandover"); if (hnd) hnd.addEventListener("click", downloadHandover);
    var mtg = $("dlMeeting"); if (mtg) mtg.addEventListener("click", downloadMeeting);
    var pkg = $("dlPackage"); if (pkg) pkg.addEventListener("click", downloadPackage);
    var audCsv = $("dlAuditCsv"); if (audCsv) audCsv.addEventListener("click", downloadAuditCsv);
    var audJson = $("dlAuditJson"); if (audJson) audJson.addEventListener("click", downloadAuditJson);
    var panel = $("brmPanel");
    if (panel) panel.addEventListener("click", function (e) {
      var b = e.target.closest("[data-brmdoc]");
      if (!b) return;
      brmPanel.sel = b.dataset.brmdoc;
      renderBrmPanel();
    });
    var res = $("batchResults");
    if (res) res.addEventListener("click", function (e) {
      if (!e.target.closest("[data-clrfilter]")) return;
      dist.dim = null; dist.key = null;
      renderResults();
    });
    bindDist();
    bindDiscMatrix();
  }

  function bindHitl() {
    var grid = $("gateGrid");
    if (grid) {
      grid.addEventListener("click", function (e) {
        var card = e.target.closest("[data-gate]");
        if (!card) return;
        hitl.gateId = card.dataset.gate;
        renderGateCards(); renderGateDetail();
      });
    }
    var sel = $("hitlDoc");
    if (sel) sel.addEventListener("change", function () {
      hitl.docId = sel.value;
      renderGateCards(); renderGateDetail(); renderAudit();
    });
    var reset = $("hitlReset");
    if (reset) reset.addEventListener("click", function () {
      hitl.byDoc[hitl.docId] = newDocState();
      hitl.gateId = "classify";
      renderGateCards(); renderGateDetail(); renderAudit(); syncAuditButtons(); renderResults();
    });
    var resetAll = $("hitlResetAll");
    if (resetAll) resetAll.addEventListener("click", function () {
      hitl.byDoc = {}; hitl.gateId = "classify";
      renderGateCards(); renderGateDetail(); renderAudit(); syncAuditButtons(); renderResults();
    });
  }

  function init() {
    if (!$("batchDocs")) return;
    renderDocs();
    renderResults();
    renderDist();
    renderSchedule();
    renderDiscMatrix();
    syncHitlDocs();
    renderGateCards();
    renderGateDetail();
    renderAudit();
    syncAuditButtons();
    bindBatch();
    bindHitl();
    setBatchMode("warn", "API 연결 확인 중…");
    health().then(function (h) {
      setBatchMode("live", "라이브 API 연결됨 · v" + (h.version || "—"));
    }, function () {
      setBatchMode("warn", "오프라인 · 내장 실측 스냅숏으로 폴백");
    });
  }

  /* 단일 분류 데모(index.html)에서도 같은 Top 3 컴포넌트를 씁니다. */
  window.NARATop3 = { html: top3Html, retention: retentionFor };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
