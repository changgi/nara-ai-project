"""
NARA-AI CPU 전용 임베딩/검색 모듈

GPU 없는 환경(노트북, RTX 3060 등)에서도 동작하는 경량 검색 시스템.
TF-IDF + BM25 기반으로 CPU만으로 시맨틱 검색을 수행한다.

사용법:
    # CPU 모드 자동 감지
    embedder = CPUEmbedder()
    vectors = embedder.embed(["기록물 검색 테스트"])
    results = embedder.search("한국전쟁 기록물", top_k=10)
"""

from __future__ import annotations

import json
import logging
import math
import os
import pickle  # 구형 .pkl 인덱스 읽기 전용(제한 언피클러) — 새 저장은 JSON
import re
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

logger = logging.getLogger("nara-ai.search.cpu")


@dataclass
class CPUSearchResult:
    """CPU 검색 결과"""
    id: str
    title: str
    content_preview: str
    score: float
    method: str  # "tfidf" | "bm25" | "hybrid"


class KoreanTokenizer:
    """한국어 간이 토크나이저 (형태소 분석기 없이 동작)

    공백 + 조사 제거 + 불용어 필터링으로 기본 토큰화.
    GPU/외부 라이브러리 불필요.
    """

    # 한국어 불용어 (기록물 도메인)
    STOPWORDS = {
        "이", "가", "은", "는", "을", "를", "에", "의", "로", "와", "과",
        "도", "만", "까지", "부터", "에서", "으로", "하다", "되다", "있다",
        "없다", "것", "수", "등", "및", "또는", "그", "이런", "저런",
        "한", "할", "함", "하는", "된", "하여", "위해", "대한", "관한",
    }

    # 조사 패턴
    JOSA_PATTERN = re.compile(r'(이|가|은|는|을|를|에|의|로|와|과|도|만|까지|부터|에서)$')

    def tokenize(self, text: str) -> list[str]:
        """텍스트를 토큰으로 분리"""
        # 특수문자 제거, 공백 분리
        text = re.sub(r'[^\w\s가-힣a-zA-Z0-9]', ' ', text)
        tokens = text.split()

        result = []
        for token in tokens:
            # 1글자 토큰 제거
            if len(token) <= 1:
                continue
            # 조사 제거 — 여러 겹일 수 있고('국무회의를' → '국무회의' → '국무회'),
            # 남는 어간이 2글자 이상일 때만 벗긴다('회의' → '회'가 되어 사라지면 안 된다)
            clean = token
            while True:
                m = self.JOSA_PATTERN.search(clean)
                if not m or len(clean) - len(m.group(0)) < 2:
                    break
                clean = clean[:m.start()]
            if len(clean) <= 1:
                continue
            # 불용어 제거
            if clean in self.STOPWORDS:
                continue
            result.append(clean.lower())

        return result


class TFIDFVectorizer:
    """TF-IDF 벡터라이저 (sklearn 없이 순수 Python 구현)

    CPU만으로 동작하며, 외부 의존성 없음.
    """

    def __init__(self):
        self.tokenizer = KoreanTokenizer()
        self.vocab: dict[str, int] = {}
        self.idf: dict[str, float] = {}
        self.doc_count = 0

    def fit(self, documents: list[str]) -> None:
        """문서 집합에서 IDF 학습"""
        self.doc_count = len(documents)
        df: dict[str, int] = defaultdict(int)

        for doc in documents:
            tokens = set(self.tokenizer.tokenize(doc))
            for token in tokens:
                df[token] += 1

        # IDF 계산
        for token, count in df.items():
            self.idf[token] = math.log((self.doc_count + 1) / (count + 1)) + 1

        # 어휘 사전 구축
        self.vocab = {token: idx for idx, token in enumerate(sorted(self.idf.keys()))}

    def transform(self, text: str) -> dict[int, float]:
        """텍스트를 TF-IDF sparse 벡터로 변환"""
        tokens = self.tokenizer.tokenize(text)
        tf = Counter(tokens)
        total = len(tokens) if tokens else 1

        vector: dict[int, float] = {}
        for token, count in tf.items():
            if token in self.vocab:
                tf_val = count / total
                idf_val = self.idf.get(token, 1.0)
                vector[self.vocab[token]] = tf_val * idf_val

        return vector

    def similarity(self, vec1: dict[int, float], vec2: dict[int, float]) -> float:
        """코사인 유사도"""
        common_keys = set(vec1.keys()) & set(vec2.keys())
        if not common_keys:
            return 0.0

        dot = sum(vec1[k] * vec2[k] for k in common_keys)
        norm1 = math.sqrt(sum(v * v for v in vec1.values()))
        norm2 = math.sqrt(sum(v * v for v in vec2.values()))

        if norm1 == 0 or norm2 == 0:
            return 0.0
        return dot / (norm1 * norm2)


class BM25:
    """BM25 검색 (CPU 전용, 순수 Python)

    Okapi BM25 구현. 한국어 기록물 검색에 최적화.
    """

    def __init__(self, k1: float = 1.5, b: float = 0.75):
        self.k1 = k1
        self.b = b
        self.tokenizer = KoreanTokenizer()
        self.doc_tokens: list[list[str]] = []
        self.doc_lengths: list[int] = []
        self.avg_doc_length: float = 0.0
        self.df: dict[str, int] = defaultdict(int)
        self.n_docs: int = 0

    def fit(self, documents: list[str]) -> None:
        """문서 컬렉션 인덱싱"""
        self.n_docs = len(documents)
        self.doc_tokens = []
        self.doc_lengths = []
        self.df = defaultdict(int)

        for doc in documents:
            tokens = self.tokenizer.tokenize(doc)
            self.doc_tokens.append(tokens)
            self.doc_lengths.append(len(tokens))

            for token in set(tokens):
                self.df[token] += 1

        self.avg_doc_length = sum(self.doc_lengths) / self.n_docs if self.n_docs > 0 else 1

    def score(self, query: str, doc_idx: int) -> float:
        """BM25 스코어 계산"""
        query_tokens = self.tokenizer.tokenize(query)
        doc_tokens = self.doc_tokens[doc_idx]
        doc_len = self.doc_lengths[doc_idx]
        tf = Counter(doc_tokens)

        score = 0.0
        for token in query_tokens:
            if token not in tf:
                continue

            # IDF
            n = self.df.get(token, 0)
            idf = math.log((self.n_docs - n + 0.5) / (n + 0.5) + 1)

            # TF with length normalization
            freq = tf[token]
            tf_norm = (freq * (self.k1 + 1)) / (
                freq + self.k1 * (1 - self.b + self.b * doc_len / self.avg_doc_length)
            )

            score += idf * tf_norm

        return score

    def search(self, query: str, top_k: int = 10) -> list[tuple[int, float]]:
        """BM25 검색"""
        scores = [(i, self.score(query, i)) for i in range(self.n_docs)]
        scores.sort(key=lambda x: x[1], reverse=True)
        return scores[:top_k]


class CPUEmbedder:
    """CPU 전용 임베딩/검색 통합 모듈

    GPU 없이도 기록물 검색이 가능하도록 TF-IDF + BM25 하이브리드 검색을 제공.
    """

    # ─── 관련도 가중치 (v1.1, 2026-12-07) ───
    # RRF(순위 융합)만 쓰면 '상위 목록에 들었다'는 이유만으로 무관한 문서에도 점수가 붙어
    # 질의와 무관한 문서가 늘 top_k를 채웠다(예: '세월호' → A-001~A-010).
    # 그래서 ① 질의 토큰과 하나도 겹치지 않는 문서는 후보에서 빼고,
    #        ② 키워드 일치(제목 > 본문 > 부분일치)·BM25·TF-IDF를 가중합하고,
    #        ③ 최소 점수(min_score) 미만은 버린다.
    KW_TITLE = 1.0        # 질의 토큰이 제목에 있음
    KW_CONTENT = 0.7      # 본문에 있음
    KW_STRONG = 0.75      # 질의 토큰이 문서 토큰 안에 들어감('기록물' ⊂ '공공기록물')
    KW_WEAK = 0.4         # 문서 토큰이 질의 토큰 안에 들어감 — 단독 근거로는 부족
    MIN_COVERAGE = 0.5    # 후보가 되려면 질의 토큰의 절반 이상이 문서에 나타나야 한다
    W_KEYWORD = 0.50      # 키워드 일치
    W_BM25 = 0.30         # BM25(문서 길이 정규화)
    W_TFIDF = 0.20        # TF-IDF 코사인
    PHRASE_BONUS = 0.15   # 질의어 전체가 한 덩어리로 등장
    DEFAULT_MIN_SCORE = 0.1

    def __init__(self, db_path: str = "data/db/cpu_vectors.json"):
        self.db_path = Path(db_path)
        self.tfidf = TFIDFVectorizer()
        self.bm25 = BM25()
        self.documents: list[dict[str, str]] = []
        self.tfidf_vectors: list[dict[int, float]] = []
        self._loaded = False
        self.min_score = self.DEFAULT_MIN_SCORE

    def index_documents(self, documents: list[dict[str, str]]) -> int:
        """문서 컬렉션 인덱싱 (CPU)

        Args:
            documents: [{"id": "...", "title": "...", "content": "..."}]
        Returns:
            인덱싱된 문서 수
        """
        self.documents = documents
        texts = [f"{d.get('title', '')} {d.get('content', '')}" for d in documents]

        logger.info(f"CPU 인덱싱 시작: {len(texts)}건")

        # TF-IDF 학습
        self.tfidf.fit(texts)
        self.tfidf_vectors = [self.tfidf.transform(t) for t in texts]

        # BM25 학습
        self.bm25.fit(texts)

        # 저장
        self._save()
        self._loaded = True

        logger.info(f"CPU 인덱싱 완료: {len(texts)}건, 어휘: {len(self.tfidf.vocab)}개")
        return len(texts)

    # ─── 키워드 일치 계산 ───
    def _token_match(self, q: str, doc_tokens: set[str]) -> float:
        """질의 토큰 하나가 문서 토큰과 얼마나 맞는가

        1.0  그대로 같은 토큰('국무회의')
        0.75 질의 토큰이 문서 토큰 안에 들어감('기록물' ⊂ '공공기록물')
        0.4  문서 토큰이 질의 토큰 안에 들어감 — 이만으로는 관련 근거로 보지 않는다
        0.0  없음
        """
        if q in doc_tokens:
            return 1.0
        for t in doc_tokens:
            if len(t) >= 2 and q in t:
                return self.KW_STRONG
        for t in doc_tokens:
            if len(t) >= 2 and t in q:
                return self.KW_WEAK
        return 0.0

    def _keyword_score(self, query_tokens: list[str], title: str, content: str) -> float:
        """제목·본문 키워드 일치도 0~1 (제목 일치를 더 무겁게)"""
        if not query_tokens:
            return 0.0
        title_tokens = set(self.tfidf.tokenizer.tokenize(title))
        content_tokens = set(self.tfidf.tokenizer.tokenize(content))
        n = len(query_tokens)
        title_hit = sum(self._token_match(q, title_tokens) for q in query_tokens) / n
        content_hit = sum(self._token_match(q, content_tokens) for q in query_tokens) / n
        weighted = self.KW_TITLE * title_hit + self.KW_CONTENT * content_hit
        return weighted / (self.KW_TITLE + self.KW_CONTENT)

    def _is_candidate(self, query_tokens: list[str], all_tokens: set[str]) -> bool:
        """질의와 관련 있다고 볼 최소 근거

        ① 질의 토큰의 절반 이상이 문서에 나타나고(커버리지)
        ② 그중 적어도 하나는 '그대로' 또는 '문서 토큰 안에 들어감' 수준이어야 한다.
        두 조건이 없으면 '세월호 침몰 사고'가 '교통사고 대책'을 끌어오는 식의
        한 글자 겹침이 결과를 채운다.
        """
        if not query_tokens:
            return False
        matched = [self._token_match(q, all_tokens) for q in query_tokens]
        hits = sum(1 for v in matched if v > 0)
        if hits == 0 or hits / len(query_tokens) < self.MIN_COVERAGE:
            return False
        return any(v >= self.KW_STRONG for v in matched)

    def search(self, query: str, top_k: int = 10, min_score: float | None = None) -> list[CPUSearchResult]:
        """하이브리드 검색 (키워드 가중 + BM25 + TF-IDF)

        Args:
            query: 검색어
            top_k: 최대 결과 수
            min_score: 최소 관련도(0~1). None이면 self.min_score 사용.
        """
        if not self._loaded:
            self._load()

        if not self.documents:
            return []

        floor = self.min_score if min_score is None else max(0.0, float(min_score))
        query_tokens = [t for t in self.tfidf.tokenizer.tokenize(query) if t]
        if not query_tokens:
            # 조사·불용어만 있는 질의 — 모든 문서가 똑같이 걸리므로 결과를 만들지 않는다
            return []

        query_vec = self.tfidf.transform(query)
        query_phrase = re.sub(r"\s+", " ", query.strip()).lower()

        # 후보: 질의 토큰과 실제로 겹치는 문서만 (무관 문서가 순위표를 채우지 않게)
        candidates: list[tuple[int, float, float, float, bool]] = []
        for idx, doc in enumerate(self.documents):
            title = doc.get("title", "") or ""
            content = doc.get("content", "") or ""
            title_tokens = set(self.tfidf.tokenizer.tokenize(title))
            content_tokens = set(self.tfidf.tokenizer.tokenize(content))
            if not self._is_candidate(query_tokens, title_tokens | content_tokens):
                continue
            kw = self._keyword_score(query_tokens, title, content)
            bm25 = self.bm25.score(query, idx)
            tfidf = self.tfidf.similarity(query_vec, self.tfidf_vectors[idx]) if idx < len(self.tfidf_vectors) else 0.0
            phrase = bool(query_phrase) and query_phrase in re.sub(r"\s+", " ", f"{title} {content}".lower())
            candidates.append((idx, kw, bm25, tfidf, phrase))

        if not candidates:
            return []

        max_bm25 = max(c[2] for c in candidates)
        max_tfidf = max(c[3] for c in candidates)

        scored: list[tuple[int, float, float]] = []
        for idx, kw, bm25, tfidf, phrase in candidates:
            score = (
                self.W_KEYWORD * kw
                + self.W_BM25 * (bm25 / max_bm25 if max_bm25 > 0 else 0.0)
                + self.W_TFIDF * (tfidf / max_tfidf if max_tfidf > 0 else 0.0)
                + (self.PHRASE_BONUS if phrase else 0.0)
            )
            scored.append((idx, kw, round(min(score, 1.0), 4)))

        # 최소 점수 미만 제거 후 상위 K개
        kept = [s for s in scored if s[2] >= floor]
        if not kept:
            return []
        kept.sort(key=lambda x: (x[2], x[1]), reverse=True)

        results = []
        for idx, _kw, score in kept[:top_k]:
            doc = self.documents[idx]
            results.append(CPUSearchResult(
                id=doc.get("id", str(idx)),
                title=doc.get("title", ""),
                content_preview=doc.get("content", "")[:200],
                score=score,
                method="hybrid",
            ))

        return results

    # ─── 인덱스 직렬화 (JSON) ────────────────────────────────────────────
    # 보안: 한때 pickle 로 저장·로드했다. pickle 은 파일을 불러오는 순간 파일 안의
    # 클래스를 그대로 실행하므로, 인덱스 파일을 바꿔치기당하면 임의 코드 실행(RCE)이
    # 된다(OWASP A08 · CWE-502). 인덱스는 dict/list/str/int/float 뿐이라 JSON 으로
    # 충분하므로 새 저장은 JSON 으로 하고, 남아 있는 구형 .pkl 은 **제한 언피클러**로만
    # 읽는다 — 사전·목록 같은 기본형 외의 객체(함수·클래스)가 들어 있으면 거부한다.
    SCHEMA = 2

    def _save(self) -> None:
        """인덱스 저장 (JSON · 원자적 교체)"""
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        data = {
            "schema": self.SCHEMA,
            "documents": self.documents,
            "tfidf_vocab": self.tfidf.vocab,
            "tfidf_idf": self.tfidf.idf,
            # dict[int, float] 는 JSON 키가 문자열이 되므로 [키, 값] 쌍으로 적는다
            "tfidf_vectors": [[[int(k), float(v)] for k, v in vec.items()] for vec in self.tfidf_vectors],
            "bm25_doc_tokens": self.bm25.doc_tokens,
            "bm25_doc_lengths": self.bm25.doc_lengths,
            "bm25_df": dict(self.bm25.df),
            "bm25_avg_doc_length": self.bm25.avg_doc_length,
            "bm25_n_docs": self.bm25.n_docs,
        }
        tmp = self.db_path.with_name(self.db_path.name + ".tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        os.replace(tmp, self.db_path)  # 쓰다 죽어도 기존 인덱스가 남는다
        logger.info(f"CPU 인덱스 저장: {self.db_path}")

    def _legacy_path(self) -> Path | None:
        """구형 pickle 인덱스 위치 — 지금 경로가 .pkl 이 아니면 같은 이름의 .pkl 을 찾는다."""
        if self.db_path.suffix == ".pkl":
            return self.db_path if self.db_path.exists() else None
        legacy = self.db_path.with_suffix(".pkl")
        return legacy if legacy.exists() else None

    @staticmethod
    def _load_legacy_pickle(raw: bytes) -> dict[str, Any]:
        """구형 pickle 인덱스 — 기본형 외의 객체는 거부하는 제한 언피클러로 읽는다."""

        class _NoGlobalsUnpickler(pickle.Unpickler):
            def find_class(self, module: str, name: str):  # noqa: D401 - 표준 훅
                raise pickle.UnpicklingError(
                    f"인덱스 파일에 허용되지 않은 객체 참조: {module}.{name}"
                )

        import io

        return _NoGlobalsUnpickler(io.BytesIO(raw)).load()

    def _apply(self, data: dict[str, Any], schema: int) -> None:
        """직렬화된 인덱스를 메모리 상태로 반영"""
        vectors = data["tfidf_vectors"]
        if schema >= 2:
            vectors = [{int(k): float(v) for k, v in vec} for vec in vectors]
        self.documents = data["documents"]
        self.tfidf.vocab = data["tfidf_vocab"]
        self.tfidf.idf = data["tfidf_idf"]
        self.tfidf_vectors = vectors
        self.bm25.doc_tokens = data["bm25_doc_tokens"]
        self.bm25.doc_lengths = data["bm25_doc_lengths"]
        self.bm25.df = defaultdict(int, data["bm25_df"])
        self.bm25.avg_doc_length = data["bm25_avg_doc_length"]
        self.bm25.n_docs = data["bm25_n_docs"]
        self._loaded = True

    def _load(self) -> None:
        """인덱스 로드 (JSON 우선, 구형 .pkl 은 제한 언피클러 · 읽은 뒤 JSON 으로 이관)"""
        if self.db_path.exists():
            raw = self.db_path.read_bytes()
            if raw.lstrip()[:1] == b"{":  # JSON
                data = json.loads(raw.decode("utf-8"))
                self._apply(data, int(data.get("schema", 1)))
                logger.info(f"CPU 인덱스 로드: {len(self.documents)}건")
                return
            # 확장자가 .json 이어도 내용이 pickle 이면(구형 배포) 제한 로드
            data = self._load_legacy_pickle(raw)
            self._apply(data, 1)
            self._save()  # 다음부터는 JSON
            logger.info(f"CPU 인덱스 로드(구형 pickle→JSON 이관): {len(self.documents)}건")
            return

        legacy = self._legacy_path()
        if legacy is not None:
            data = self._load_legacy_pickle(legacy.read_bytes())
            self._apply(data, 1)
            self._save()
            logger.info(f"CPU 인덱스 이관: {legacy} → {self.db_path} ({len(self.documents)}건)")
            return

        logger.warning(f"인덱스 파일 없음: {self.db_path}")
