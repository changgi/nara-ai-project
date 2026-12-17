# -*- coding: utf-8 -*-
"""보안 회귀 시험 — CPU 인덱스 역직렬화 · 내부 오류 노출

1) 인덱스는 pickle 이 아니라 JSON 으로 저장된다 (CWE-502 · OWASP A08)
   — 인덱스 파일을 바꿔치기해도 코드가 실행되지 않아야 한다.
2) 구형 .pkl 인덱스는 제한 언피클러로만 읽고, 기본형이 아닌 객체 참조는 거부한다.
3) API 오류 응답은 내부 예외 문자열을 그대로 돌려주지 않는다 (CWE-209).
"""

from __future__ import annotations

import json
import os
import pickle
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.search.embedding.cpu_embedder import CPUEmbedder  # noqa: E402


DOCS = [
    {"id": "1", "title": "기록물 관리 지침", "content": "국가기록원의 기록물 보존 및 관리 체계"},
    {"id": "2", "title": "정부혁신 추진계획", "content": "행정안전부는 디지털 정부혁신을 추진한다"},
]


class _Evil:
    """역직렬화되면 파일을 만드는(코드 실행) payload"""

    def __init__(self, marker: str):
        self.marker = marker

    def __reduce__(self):
        return (os.system, (f"touch {self.marker}",))


def test_index_is_saved_as_json_not_pickle(tmp_path):
    db = tmp_path / "index.json"
    emb = CPUEmbedder(db_path=str(db))
    emb.index_documents(DOCS)

    raw = db.read_bytes()
    assert raw.lstrip()[:1] == b"{", "인덱스가 JSON 이 아니다"
    data = json.loads(raw.decode("utf-8"))
    assert data["schema"] >= 2
    assert data["documents"] == DOCS

    # pickle 로는 읽히지 않아야 한다 — 형식이 실제로 바뀌었다는 증거
    with pytest.raises(Exception):
        pickle.loads(raw)

    # 다시 읽어도 같은 결과
    again = CPUEmbedder(db_path=str(db))
    assert [r.id for r in again.search("기록물", top_k=2)]


def test_legacy_pickle_index_is_migrated_to_json(tmp_path):
    """구형 .pkl 인덱스(기본형만 담긴 dict)는 안전하게 읽고 JSON 으로 이관한다."""
    legacy = tmp_path / "index.pkl"
    writer = CPUEmbedder(db_path=str(legacy.with_suffix(".json")))
    writer.index_documents(DOCS)

    # write 가 만든 JSON 을 구형 pickle 형식으로 되돌려 놓는다(구형 배포 재현)
    old_format = {
        "documents": writer.documents,
        "tfidf_vocab": writer.tfidf.vocab,
        "tfidf_idf": writer.tfidf.idf,
        "tfidf_vectors": writer.tfidf_vectors,
        "bm25_doc_tokens": writer.bm25.doc_tokens,
        "bm25_doc_lengths": writer.bm25.doc_lengths,
        "bm25_df": dict(writer.bm25.df),
        "bm25_avg_doc_length": writer.bm25.avg_doc_length,
        "bm25_n_docs": writer.bm25.n_docs,
    }
    legacy.write_bytes(pickle.dumps(old_format, protocol=4))

    target = tmp_path / "index.json"
    target.unlink()  # JSON 이 없는 상태에서 .pkl 만 남긴다

    migrated = CPUEmbedder(db_path=str(target))
    assert len(migrated.search("기록물", top_k=2)) >= 1
    assert target.exists(), "구형 인덱스가 JSON 으로 이관되지 않았다"
    assert target.read_bytes().lstrip()[:1] == b"{"


def test_malicious_pickle_is_rejected(tmp_path):
    """기본형이 아닌 객체(코드 실행)를 담은 pickle 은 로드 전에 거부한다."""
    marker = tmp_path / "pwned"
    payload = tmp_path / "evil.pkl"
    payload.write_bytes(pickle.dumps({"documents": _Evil(str(marker))}, protocol=4))

    emb = CPUEmbedder(db_path=str(payload))
    with pytest.raises(pickle.UnpicklingError):
        emb._load()  # noqa: SLF001 - 회귀 시험은 내부 로더를 직접 확인한다
    assert not marker.exists(), "역직렬화 payload 가 실행됐다"


def test_brm_api_error_hides_internal_detail(monkeypatch):
    """BRM 프록시는 예외 문자열 대신 안내 문구 + 추적 ID 만 돌려준다."""
    import asyncio
    import types

    sys.path.insert(0, str(ROOT / "api"))
    app_mod = pytest.importorskip("app")

    fake = types.ModuleType("src.brm.parser")

    async def _boom(**_kwargs):
        raise RuntimeError("postgres://user:pw@10.0.0.5:5432 internal stack")

    fake.fetch_brm_api = _boom
    monkeypatch.setitem(sys.modules, "src.brm.parser", fake)

    out = asyncio.new_event_loop().run_until_complete(app_mod.brm_api_proxy(page=1, per_page=1))
    assert "error_id" in out
    assert "internal stack" not in json.dumps(out, ensure_ascii=False)
    assert "postgres" not in json.dumps(out, ensure_ascii=False)
