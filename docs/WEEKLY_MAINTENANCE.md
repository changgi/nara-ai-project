# 주간 유지보수 (WEEKLY_MAINTENANCE.md)

> 매주 한 번, 사람이 아니라 **에이전트가 돌려도 되는** 점검 목록. 결과는 숫자로 적는다(예: "95 → 88 KB").
> 규칙: 읽고 재는 것만 자동으로 한다. **커밋 · 푸시 · 배포 · 삭제는 사람의 승인 뒤에** 한다.
> 최종 갱신: 2026-12-25

## 체크리스트

- [ ] **죽은 코드(dead code)** — `ruff check src/ tests/` 의 미사용 import(F401)·미정의 이름과, 아무도 부르지 않는 `src/` 모듈 목록·줄 수
- [ ] **안 쓰는 의존성** — `requirements.txt` · `requirements-ml.txt` · `package.json` 에서 한 번도 import 되지 않는 패키지
- [ ] **불안정 테스트(flaky)** — `python3 -m pytest tests/unit -q` 를 3번 돌려 결과가 바뀌는 시험을 표시하고 원인 한 줄. CPU 기기 고정 실패 3개(Graph 2 · legacy GPU 설정 1)는 flaky 와 따로 적는다
- [ ] **CI 시간** — GitHub Actions `deploy-prebuilt` · `pages build and deployment` 소요 시간과 지난주 대비. `ci.yml` 은 트리거가 `main` 이라 `master` 푸시로는 돌지 않는다 — 트리거·ruff 결과를 함께 확인한다
- [ ] **번들 · 저장소 용량** — `docs/index.html`(약 131 KB) · `docs/NARA-AI-과제기획서.pptx`(약 273 KB) · `data/db/cpu_vectors.json` 등 큰 파일 TOP 5 와 `git count-objects -vH`
- [ ] **문서 최신화** — `python3 scripts/verify_doc_sync.py --gate`(파이프라인 11단계 · 단위 시험 103개 · MCP 서버 5개), README · `docs/PRODUCT.md` · `DESIGN.md` · `SECURITY.md` 의 숫자와 명령이 코드와 맞나
- [ ] **의존성 · 보안** — `pip list --outdated`, 알려진 취약점, CI 보안 스캔(Semgrep · Trivy · TruffleHog), 비밀 키 섞임(RS-10), `python3 scripts/gate_selftest.py`
- [ ] **남겨 둔 표시** — 코드의 TODO · FIXME · 임시 주석 개수와 늘어난 것
- [ ] **크래시 · 오류 로그** — 지난주 반복된 오류 상위 3개(예: CPU 인덱스 폴백, 오류 응답 내부정보 노출)
- [ ] **에이전틱 저장소 표준** — `repo_standard.py lint` 100/100, `run` PASS(`ready_ms` 실측 · `ci_p90_minutes` 미측정 표기)

## 보고 형식

| 항목 | 지난주 | 이번 주 | 조치(했나 / 사람이 정할 것) |
|---|---|---|---|
| 예: 번들 KB | 95 | 88 | 정리함 |
| 예: 단위 시험 통과 | 100 / 103 | 100 / 103 | 사람이 정할 것 — GPU · 추가 패키지 환경 확인 |
