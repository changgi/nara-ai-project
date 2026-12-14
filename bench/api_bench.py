#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""NARA-AI — 검색 API 실측 (재현 가능)

배포된 인스턴스(Vercel · CPU 모드 · 샘플 기록 25건)에 실제로 요청해 잰다.
숫자는 docs/index.html · README 의 '실측' 표로 그대로 옮긴다.

    python3 bench/api_bench.py                              # 기본: 배포 인스턴스
    python3 bench/api_bench.py --base http://127.0.0.1:8080  # 로컬 CPU 모드도 같은 방식

측정
  · /health 응답 지연 (5회, 웜업 1회 제외)
  · 질의 12건의 /search 지연 (왕복 벽시계 + 서버가 보고한 processing_time_ms)
  · 상위 3건 안에 기대 기록물이 든 비율 (hit@3)
  · 결과 0건 질의 수

한계 (이 스크립트가 같이 출력한다)
  · 표본 기록 25건짜리 데모 코퍼스다. 실제 기관 기록물(수백만 건)의 성능이 아니다.
  · 질의 12건과 기대 기록물은 데모 데이터 제목을 보고 사람이 짝지은 것이다.
  · 정답이 코퍼스에 없는 질의(노이즈)는 넣지 않았다 — 오탐률은 재지 않았다.
"""

from __future__ import annotations

import argparse
import json
import statistics
import time
import urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

OUT = Path(__file__).resolve().parent / "results" / "api_benchmark.json"

# 질의 → 기대 기록물 제목 조각 (배포 인덱스의 id 는 A-001 형식이라 제목으로 맞춘다)
QUERIES = [
    ("정부혁신 추진계획", ["정부혁신 추진계획"]),
    ("공공기록물 관리 지침 개정", ["공공기록물 관리 지침"]),
    ("기록물관리 전문요원 배치 현황", ["전문요원 배치"]),
    ("한국전쟁 외교문서 공개", ["한국전쟁 외교문서"]),
    ("비밀해제 심사 기준", ["비밀해제 심사 기준"]),
    ("일제강점기 토지대장 디지털화", ["토지대장"]),
    ("RiC-CM 국내 적용 가이드", ["RiC-CM"]),
    ("전자기록물 장기보존 포맷", ["장기보존 포맷"]),
    ("기록물 보존기간 책정 기준표", ["보존기간 책정"]),
    ("지방기록물관리기관 설립", ["지방기록물관리기관"]),
    ("세종실록 디지털 복원", ["세종실록"]),
    ("미국 NARA AI 사례", ["NARA"]),
]

# 같은 뜻을 제목 그대로 쓰지 않고 바꿔 쓴 질의 — 실제 담당자 질문에 가깝게
PARAPHRASE = [
    ("기록물 넘길 때 전산으로 확인하는 시스템", ["이관"]),
    ("30년 지나면 자동으로 공개되나요", ["비밀해제"]),
    ("옛 한자 문서를 읽을 수 있게 하는 사업", ["토지대장", "세종실록", "복원"]),
    ("우리 기관이 AI 쓸 때 지켜야 하는 것", ["AI 기본법"]),
    ("다른 나라 기록원은 AI를 어떻게 쓰나", ["NARA", "TNA"]),
]


def post(base: str, path: str, body: dict, timeout: float = 30.0) -> tuple[dict, float]:
    req = urllib.request.Request(
        f"{base}{path}", data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json"}, method="POST")
    t0 = time.perf_counter()
    with urllib.request.urlopen(req, timeout=timeout) as r:
        data = json.loads(r.read().decode("utf-8"))
    return data, (time.perf_counter() - t0) * 1000


def get(base: str, path: str, timeout: float = 30.0) -> tuple[dict, float]:
    t0 = time.perf_counter()
    with urllib.request.urlopen(f"{base}{path}", timeout=timeout) as r:
        data = json.loads(r.read().decode("utf-8"))
    return data, (time.perf_counter() - t0) * 1000


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="NARA-AI 검색 API 실측")
    ap.add_argument("--base", default="https://nara-ai-project.vercel.app")
    ap.add_argument("--top-k", type=int, default=3)
    ap.add_argument("--out", default=str(OUT))
    args = ap.parse_args(argv)

    health, _ = get(args.base, "/health")           # 워밍업
    health_ms = [get(args.base, "/health")[1] for _ in range(5)]

    hits = 0
    rows, misses = [], []
    wall, server_ms = [], []
    empty = 0
    for q, expect in QUERIES + PARAPHRASE:
        data, ms = post(args.base, "/search", {"query": q, "top_k": args.top_k})
        wall.append(ms)
        pm = data.get("processing_time_ms")
        if isinstance(pm, (int, float)):
            server_ms.append(float(pm))
        ids = [r.get("id") for r in data.get("results", [])]
        titles = [r.get("title") or "" for r in data.get("results", [])]
        ok = any(any(e in t for t in titles) for e in expect)
        hits += ok
        if not ids:
            empty += 1
        rows.append({"q": q, "expect": expect, "top_ids": ids, "top_titles": titles,
                     "hit_at_k": ok, "wall_ms": round(ms, 1), "server_ms": pm})
        if not ok:
            misses.append(rows[-1])

    easy_rows = rows[:len(QUERIES)]
    para_rows = rows[len(QUERIES):]

    rep = {
        "generated": datetime.now(timezone(timedelta(hours=9))).isoformat(timespec="seconds"),
        "base": args.base,
        "mode": data.get("mode"), "env": data.get("env"),
        "sample": {"queries": len(rows), "easy": len(QUERIES), "paraphrase": len(PARAPHRASE), "top_k": args.top_k,
                   "records": health.get("records") or health.get("total_records")},
        "metrics": {
            "hit_at_k": round(hits / len(rows), 4),
            "hit_at_k_easy": round(sum(r["hit_at_k"] for r in easy_rows) / len(easy_rows), 4),
            "hit_at_k_paraphrase": round(sum(r["hit_at_k"] for r in para_rows) / len(para_rows), 4),
            "empty_results": empty,
            "health_ms_median": round(statistics.median(health_ms), 1),
            "search_wall_ms_median": round(statistics.median(wall), 1),
            "search_wall_ms_p95": round(sorted(wall)[max(0, int(len(wall) * 0.95) - 1)], 1),
            "search_server_ms_median": round(statistics.median(server_ms), 1) if server_ms else None,
        },
        "rows": rows,
        "misses": misses,
    }
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps(rep, ensure_ascii=False, indent=2), encoding="utf-8")

    m = rep["metrics"]
    print(f"대상 {args.base} · mode {rep['mode']} · env {rep['env']}")
    print(f"질의 {len(rows)}건(제목형 {len(QUERIES)} · 바꿔쓰기 {len(PARAPHRASE)}) · top {args.top_k}")
    print(f"hit@{args.top_k} 전체 {m['hit_at_k']:.3f} — 제목형 {m['hit_at_k_easy']:.3f} · 바꿔쓰기 {m['hit_at_k_paraphrase']:.3f} · 결과 0건 {empty}건")
    print(f"/health 중앙값 {m['health_ms_median']}ms · 검색 왕복 중앙값 {m['search_wall_ms_median']}ms "
          f"(p95 {m['search_wall_ms_p95']}ms) · 서버 보고 {m['search_server_ms_median']}ms")
    for x in misses:
        print(f"  미스: {x['q']} → {x['top_titles']}")
    print(f"JSON → {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
