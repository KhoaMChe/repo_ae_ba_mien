"""Hiểu câu hỏi: câu tự do → {intent_id, confidence, slots, method}.

Chuỗi xử lý (bước DUY NHẤT được phép dùng AI):
 1. Chuẩn hóa tiếng Việt (giữ dấu + bản không dấu).
 2. Khớp bảng từ đồng nghĩa dân gian (synonyms + folk_names). Mục đích đời sống (su_kien)
    thắng mục đích thủ tục khi cùng khớp ("sao y bằng để xin việc" → xin việc).
 3. Nếu không khớp: BM25 (+ embedding nếu bật) → hợp nhất điểm theo trọng số trong manifest.
 4. LLM (nếu LLM_PROVIDER được set) – kết quả phải qua validate, sai → bỏ.
Trích slot bằng lexicon (luật), không dùng AI.
"""

from __future__ import annotations

import math
import os
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from . import llm
from .loader import DataBundle
from .normalize import has_diacritics, normalize, phrase_match, strip_accents


# ------------------------------------------------------------------ BM25 ----

class BM25:
    """BM25 Okapi tối giản (tránh phụ thuộc ngoài; kết quả tương đương rank_bm25)."""

    def __init__(self, corpus: list[list[str]], k1: float = 1.5, b: float = 0.75) -> None:
        self.k1, self.b = k1, b
        self.docs = corpus
        self.n = len(corpus)
        self.avgdl = sum(len(d) for d in corpus) / max(self.n, 1)
        df: dict[str, int] = {}
        for d in corpus:
            for t in set(d):
                df[t] = df.get(t, 0) + 1
        self.idf = {t: math.log(1 + (self.n - f + 0.5) / (f + 0.5)) for t, f in df.items()}
        self.tf = [{t: d.count(t) for t in set(d)} for d in corpus]

    def scores(self, query: list[str]) -> list[float]:
        out = []
        for i, d in enumerate(self.docs):
            s, dl = 0.0, len(d)
            for q in query:
                f = self.tf[i].get(q, 0)
                if f:
                    s += self.idf[q] * f * (self.k1 + 1) / (f + self.k1 * (1 - self.b + self.b * dl / self.avgdl))
            out.append(s)
        return out


def analyze(text: str, stopwords: set[str], accents: bool = True) -> list[str]:
    t = normalize(text)
    if not accents:
        t = strip_accents(t)
    syl = t.split()
    uni = [s for s in syl if s not in stopwords]
    bi = [f"{a}_{b}" for a, b in zip(syl, syl[1:])]
    return uni + bi


# ------------------------------------------------------------- embedding ----

class EmbeddingScorer:
    """Embedding tiếng Việt qua sentence-transformers (tùy chọn). Cache vector trong data/.cache."""

    def __init__(self, model_name: str, passages: list[str], cache_dir: Path) -> None:
        from sentence_transformers import SentenceTransformer  # type: ignore[import-not-found]
        import numpy as np

        self.np = np
        self.model_name = model_name
        self.is_e5 = "e5" in model_name
        self.model = SentenceTransformer(model_name)
        cache_dir.mkdir(parents=True, exist_ok=True)
        import hashlib

        key = hashlib.sha1(("\n".join(passages) + model_name).encode()).hexdigest()[:12]
        path = cache_dir / f"emb_{re.sub(r'[^a-z0-9]+', '_', model_name.lower())}_{key}.npy"
        if path.exists():
            self.passages = np.load(path)
        else:
            self.passages = self._encode([("passage: " if self.is_e5 else "") + p for p in passages])
            np.save(path, self.passages)

    def _encode(self, texts: list[str]) -> Any:
        return self.model.encode(texts, normalize_embeddings=True, show_progress_bar=False)

    def scores(self, query: str) -> list[float]:
        q = self._encode([("query: " if self.is_e5 else "") + query])[0]
        return [max(0.0, float(x)) for x in self.passages @ q]


# ---------------------------------------------------------------- index ----

@dataclass
class IntentIndex:
    purpose_ids: list[str]
    phrases: dict[str, list[str]]
    bm25_acc: BM25
    bm25_noacc: BM25
    stopwords: set[str]
    passages: list[str]
    embedding: EmbeddingScorer | None = None
    proc_phrases: dict[str, list[str]] = field(default_factory=dict)


def purpose_phrases(bundle: DataBundle, purpose_id: str) -> list[str]:
    p = bundle.purposes[purpose_id]
    out = list(p.synonyms)
    if p.kind == "thu_tuc":
        for pp in p.procedures:
            proc = bundle.procedures[pp.code]
            out += proc.folk_names
    return out


def procedure_phrases(bundle: DataBundle, code: str) -> list[str]:
    proc = bundle.procedures[code]
    return [*proc.folk_names, proc.official_name]


_INDEX_CACHE: dict[str, IntentIndex] = {}


def build_index(bundle: DataBundle, *, use_embedding: bool | None = None) -> IntentIndex:
    if use_embedding is None:
        use_embedding = os.getenv("INTENT_EMBEDDING") == "1"
    key = f"{bundle.content_hash}:{use_embedding}"
    if key in _INDEX_CACHE:
        return _INDEX_CACHE[key]
    stop = set(bundle.lexicon.stopwords)
    ids = list(bundle.purposes)
    phrases = {pid: purpose_phrases(bundle, pid) for pid in ids}
    passages = []
    for pid in ids:
        p = bundle.purposes[pid]
        names = [bundle.procedures[pp.code].official_name for pp in p.procedures]
        passages.append(" . ".join([p.name, p.description, *phrases[pid], *names]))
    emb = None
    if use_embedding:
        try:
            emb = EmbeddingScorer(
                str(bundle.manifest.intent.get("embedding_model", "intfloat/multilingual-e5-base")),
                passages,
                Path(__file__).resolve().parent.parent / "data" / ".cache",
            )
        except Exception:  # noqa: BLE001 – thiếu thư viện/model → chạy không embedding
            emb = None
    idx = IntentIndex(
        purpose_ids=ids,
        phrases=phrases,
        bm25_acc=BM25([analyze(x, stop) for x in passages]),
        bm25_noacc=BM25([analyze(x, stop, accents=False) for x in passages]),
        stopwords=stop,
        passages=passages,
        embedding=emb,
        proc_phrases={c: procedure_phrases(bundle, c) for c in bundle.procedures},
    )
    _INDEX_CACHE[key] = idx
    return idx


# --------------------------------------------------------------- scoring ----

def synonym_scores(bundle: DataBundle, idx: IntentIndex, text: str) -> dict[str, float]:
    """1.0 cho su_kien khớp, 0.8 cho thu_tuc khớp (+ thưởng nhỏ theo độ dài cụm khớp)."""
    out: dict[str, float] = {}
    for pid in idx.purpose_ids:
        matched = [ph for ph in idx.phrases[pid] if phrase_match(text, ph)]
        if not matched:
            continue
        longest = max(len(normalize(m).split()) for m in matched)
        base = 0.9 if bundle.purposes[pid].kind == "su_kien" else 0.7
        out[pid] = min(1.0, base + 0.02 * longest)
    return out


def _minmax(xs: list[float]) -> list[float]:
    hi = max(xs) if xs else 0.0
    return [x / hi if hi > 0 else 0.0 for x in xs]


def rank(
    bundle: DataBundle,
    text: str,
    *,
    use_synonyms: bool = True,
    use_bm25: bool = True,
    use_embedding: bool | None = None,
) -> list[tuple[str, float, str]]:
    """Xếp hạng toàn bộ mục đích: [(purpose_id, score, method)], score giảm dần."""
    idx = build_index(bundle, use_embedding=use_embedding)
    if use_synonyms:
        syn = synonym_scores(bundle, idx, text)
        if syn:
            ranked = sorted(syn.items(), key=lambda kv: (-kv[1], kv[0]))
            rest = [p for p in idx.purpose_ids if p not in syn]
            fallback = rank(bundle, text, use_synonyms=False, use_bm25=use_bm25, use_embedding=use_embedding)
            tail = [(p, s * 0.5, m) for p, s, m in fallback if p in rest]
            return [(p, s, "synonym") for p, s in ranked] + tail
    weights = bundle.manifest.intent.get("weights", {})
    parts: list[tuple[float, list[float], str]] = []
    if use_bm25:
        bm = idx.bm25_acc if has_diacritics(text) else idx.bm25_noacc
        raw = bm.scores(analyze(text, idx.stopwords, accents=has_diacritics(text)))
        # Độ tin tuyệt đối: điểm BM25 tốt nhất bão hòa theo 1 - e^(-x/4).
        top = max(raw) if raw else 0.0
        sat = 1 - math.exp(-top / 4)
        parts.append((float(weights.get("bm25", 0.25)), [x * sat for x in _minmax(raw)], "bm25"))
    if idx.embedding is not None:
        parts.append((float(weights.get("embedding", 0.15)), idx.embedding.scores(normalize(text)), "embedding"))
    if not parts:
        return [(p, 0.0, "none") for p in idx.purpose_ids]
    wsum = sum(w for w, _, _ in parts) or 1.0
    method = "+".join(m for _, _, m in parts)
    fused = [sum(w * s[i] for w, s, _ in parts) / wsum for i in range(len(idx.purpose_ids))]
    return sorted(
        ((pid, fused[i], method) for i, pid in enumerate(idx.purpose_ids)), key=lambda x: (-x[1], x[0])
    )


# ------------------------------------------------------------ slot fill ----

def extract_slots(bundle: DataBundle, text: str, purpose_id: str | None = None) -> dict[str, Any]:
    best: dict[str, tuple[int, Any]] = {}
    for sp in bundle.lexicon.slot_patterns:
        for pat in sp.patterns:
            if phrase_match(text, pat):
                n = len(normalize(pat))
                if sp.slot not in best or n > best[sp.slot][0]:
                    best[sp.slot] = (n, sp.value)
    slots: dict[str, Any] = {k: v for k, (_, v) in best.items()}
    norm = normalize(text)
    for slot, regexes in bundle.lexicon.numeric_patterns.items():
        for rx in regexes:
            m = re.search(rx, norm)
            if m:
                slots[slot] = int(m.group(1))
                break
    if purpose_id and bundle.purposes[purpose_id].kind == "su_kien":
        idx = build_index(bundle, use_embedding=False)
        for pp in bundle.purposes[purpose_id].procedures:
            hints = bundle.lexicon.procedure_slot_hints.get(pp.code)
            if hints and any(phrase_match(text, ph) for ph in idx.proc_phrases[pp.code]):
                for k, v in hints.items():
                    slots.setdefault(k, v)
    return slots


def mentioned_procedures(bundle: DataBundle, text: str) -> list[str]:
    idx = build_index(bundle, use_embedding=False)
    return [c for c, phs in idx.proc_phrases.items() if any(phrase_match(text, p) for p in phs)]


# ---------------------------------------------------------------- public ----

def detect_intent(bundle: DataBundle, text: str, *, use_llm: bool | None = None) -> dict[str, Any]:
    ranked = rank(bundle, text)
    min_conf = float(bundle.manifest.intent.get("min_confidence", 0.2))
    top_id, top_score, method = ranked[0] if ranked else (None, 0.0, "none")
    result: dict[str, Any] = {
        "intent_id": top_id if top_score >= min_conf else None,
        "confidence": round(top_score, 4),
        "method": method,
        "candidates": [{"intent_id": p, "score": round(s, 4)} for p, s, _ in ranked[:3]],
        "mentioned_procedures": mentioned_procedures(bundle, text),
    }
    if (use_llm if use_llm is not None else llm.enabled()) and method != "synonym":
        parsed = llm.parse(bundle, text)
        if parsed is not None:
            result["intent_id"] = parsed["intent_id"]
            result["method"] = "llm"
            result["llm_slots"] = parsed["slots"]
    slots = extract_slots(bundle, text, result["intent_id"])
    for k, v in (result.get("llm_slots") or {}).items():
        slots.setdefault(k, v)
    result["slots"] = slots
    return result
