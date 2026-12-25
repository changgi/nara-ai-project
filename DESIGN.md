# nara-ai — 디자인 규칙 (DESIGN.md)

> 화면의 색 · 글꼴 · 간격 · 컴포넌트를 이 문서의 토큰만으로 정한다. 상세 점검은 `design-md` 스킬을 쓴다.
> 최종 갱신: 2026-12-25

화면은 두 벌이다. **쇼케이스**(`docs/index.html`, GitHub Pages)는 도록형 다크 에디토리얼, **앱 UI**(`public/index.html`, FastAPI `GET /`)는 밝은 실무 화면이다. 두 벌의 토큰을 섞지 않는다.

## 색 (Color)

### 쇼케이스 — `docs/index.html` `:root`

| 토큰 | 값 | 용도 |
|---|---|---|
| `--bg` / `--bg-soft` | `#14110f` / `#191512` | 바탕 |
| `--surface` / `--surface-2` | `#1d1916` / `#231e19` | 패널 |
| `--line` / `--line-strong` | `rgba(242,236,223,.10)` / `rgba(230,189,114,.30)` | 머리카락 굵기 테두리 |
| `--text` / `--muted` / `--dim` | `#f2ecdf` / `#c9bfae` / `#9d9182` | 본문 / 보조 / 흐린 글자 |
| `--gold` / `--gold-2` | `#e6bd72` / `#c99b4f` | 강조 한 줄, 초점, hover |
| `--olive` / `--mint` / `--amber` / `--rose` | `#a8ae5a` / `#8fd9b0` / `#d9a45c` / `#d97b7b` | 상태 태그(정상·공개·주의·오류) |

- 금빛 한 줄(`--gold`)과 머리카락 굵기 테두리, 각진 모서리(`--radius: 2px`, 대부분 `border-radius: 0`)만 쓴다.
- **그라디언트·발광·유리 효과는 쓰지 않는다.** 배경은 항상 단색 토큰이다.
- 오류 문구는 `--rose` 계열(`#e6b6b6` 글자, `rgba(217,123,123,.35)` 테두리).

### 앱 UI — `public/index.html`

| 토큰 | 값 |
|---|---|
| 바탕 / 카드 | `#f0f2f5` / `#ffffff` |
| 글자 | `#1a1a2e` (본문), `#3b4252` (보조) |
| 강조 · 초점 | `#2b4bc8` (hover `#2440b3`) |
| 테두리 | `#e0e5ec` |

## 글꼴 (Font)

- 제목: `--serif` — `"Noto Serif KR"`(로컬 `docs/fonts/noto-serif-kr.woff2`), 없으면 AppleMyungjo · Nanum Myeongjo.
- 본문: `--font` — `Pretendard Variable`(로컬 `docs/fonts/pretendard-var.woff2`), 16px · 줄높이 1.78 · 자간 -0.003em · `word-break: keep-all`.
- 라벨·수치·코드: `--mono` — `SFMono-Regular` · `JetBrains Mono` · `D2Coding`. eyebrow 는 11px · 자간 0.2em · 대문자.
- 크기 단계(쇼케이스): hero 제목 `clamp(31px,3.9vw,50px)`, 섹션 제목 `clamp(24px,2.7vw,36px)`, 리드 `clamp(15px,1.15vw,17px)`, 본문 14.5~16px.
- 제목은 600 굵기 · 자간 -0.022em · 줄높이 1.26~1.3. 강조는 기울임 대신 `--gold` 색(`h1 em`).

## 간격 (Spacing)

- 4px 배수를 기본으로 8 · 12 · 16 · 24 · 36 · 48px 을 쓴다: 컴포넌트 안 11~16px, 카드 사이 12~16px, 섹션 머리 아래 36px, 그리드 gap `clamp(24px,4vw,56px)`.
- 본문 폭: `.wrap { width: min(1200px, 100% - 48px) }` — 양옆 최소 24px.
- 섹션 세로 여백 `clamp(56px,7vw,96px)`, hero `clamp(56px,7vw,104px) 0 clamp(40px,5vw,64px)`.
- 헤더 높이 66px. 브레이크포인트 1080px · 900px · 760px · 430px. 760px 이하에서 패널 여백 22px → 16px.

## 컴포넌트 (Component)

| 컴포넌트 | 규칙 |
|---|---|
| 버튼 `.btn` | 각진 모서리, 13.5px 600, `10px 16px`. `-primary` 는 `--gold` 바탕 + `#14110f` 글자(hover `--gold-2`), `-ghost` 는 투명 바탕 + `--line-strong` 테두리(hover `--gold` 글자). 760px 이하 최소 높이 44px |
| 입력 `.field input/textarea/select` | 바탕 `--bg`, 테두리 1px `--line`, `11px 13px`, 14px. 초점: 테두리·외곽선 `--gold`. textarea 최소 96px |
| 탭 `.tab` | 아래 2px 선. 선택(`aria-selected="true"`)에 `--gold` 선 · `--text` 글자, hover `--gold` |
| 결과 행 `.result` | 왼쪽 2px `--line-strong` → hover `--gold`. 순번은 `--mono`, 검색어 표시 `<mark>` 는 투명 바탕 + `--gold` 밑줄 |
| 태그 `.tag` | 10px `--mono` 대문자, 1px 테두리. 상태색(mint·amber·rose·blue)은 글자·테두리에만 |
| 패널 `.panel` / `.panel-card` | 22~24px 여백, 1px `--line`, 바탕 투명 |
| 언어 전환 `.lang-sw` | KO/EN 두 버튼, 켜진 쪽 `--gold` 바탕. 430px 이하 44×44px |

- 상태는 색만으로 알리지 않는다 — 점 표시(`.demo-status .b`) · 문구 · `aria-selected` 를 함께 쓴다.
- 앱 UI(`public/index.html`)는 둥근 모서리(8~20px)를 쓰지만 강조색 · 초점 규칙은 같다.

## 접근성 (Accessibility)

- 초점 표시: `:focus-visible { outline: 2px solid var(--gold); outline-offset: 3px }` — 지우지 않는다.
- 명도 대비 WCAG AA 4.5:1 — 자동 감사 430개 중 430개 통과(2026-12-14, `scripts/design_17_audit.py`).
- 터치 타겟 44px 이상 — 760px 이하에서 버튼 · 탭 · 입력 · nav 링크 최소 높이 44px, 감사 73개 중 73개.
- 키보드: 건너뛰기 링크(`.skip`), 탭 순서, `aria-selected` · `aria-expanded` 를 유지한다.
- 모션: `prefers-reduced-motion: reduce` 에서 애니메이션 · 트랜지션을 모두 끄고 `.reveal` 을 즉시 보인다(감축 시 136 → 0).
- 가로 넘침 0px — 360~1920px 8종 뷰포트. KO/EN 전환(`?lang=en`)에서도 기록물 제목 · BRM 명 같은 자료 값은 원문 표기를 유지한다.
