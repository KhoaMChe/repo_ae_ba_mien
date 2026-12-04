"""RQ1 – Truy xuất theo tình huống / ngôn ngữ đời thường so với tìm theo từ khóa.

Phần A (chọn mục đích/thủ tục): Recall@1/3/5, MRR trên queries.csv (báo cáo trên tập test).
  Phương pháp: cong_dvc (nhật ký ô tìm kiếm Cổng), bm25, tfidf_char, e5 (nếu có),
  hybrid, full (synonyms + hybrid). Ablation: bỏ synonyms / bỏ embedding / bỏ bm25.
Phần B (checklist): tỷ lệ bỏ sót giấy tờ bắt buộc, tỷ lệ yêu cầu thừa, đúng tập thủ tục,
  độ phủ dẫn nguồn trên bộ TestCase: rules_full, rules_no_clarify, no_rules, (LLM chấm tay).
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd

from engine import apply_answers, evaluate, load_bundle
from engine.golden import missing_sources
from engine.intent import analyze, build_index, extract_slots, synonym_scores
from engine.loader import DataBundle
from engine.logic import truthy
from engine.normalize import has_diacritics, normalize, strip_accents

from .common import DATA, RESULTS, reciprocal_rank, recall_at_k

KS = (1, 3, 5)


@dataclass
class Components:
    ids: list[str]
    syn: dict[str, float]
    bm25: np.ndarray
    tfidf: np.ndarray
    e5: np.ndarray | None


class Scorers:
    def __init__(self, bundle: DataBundle, use_embedding: bool) -> None:
        from sklearn.feature_extraction.text import TfidfVectorizer

        self.bundle = bundle
        self.idx = build_index(bundle, use_embedding=False)
        self.ids = self.idx.purpose_ids
        docs = [normalize(p) + " " + strip_accents(normalize(p)) for p in self.idx.passages]
        self.vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4), sublinear_tf=True)
        self.mat = self.vec.fit_transform(docs)
        self.e5 = None
        self.e5_error = None
        if use_embedding:
            try:
                emb_idx = build_index(bundle, use_embedding=True)
                self.e5 = emb_idx.embedding
                if self.e5 is None:
                    self.e5_error = "sentence-transformers/model không tải được"
            except Exception as e:  # noqa: BLE001
                self.e5_error = str(e)

    def components(self, text: str) -> Components:
        acc = has_diacritics(text)
        bm = (self.idx.bm25_acc if acc else self.idx.bm25_noacc).scores(analyze(text, self.idx.stopwords, accents=acc))
        bm = np.array(bm)
        sat = 1 - math.exp(-bm.max() / 4) if bm.max() > 0 else 0.0
        bm = bm / bm.max() * sat if bm.max() > 0 else bm
        q = self.vec.transform([normalize(text)])
        tf = (self.mat @ q.T).toarray().ravel()
        e5 = np.array(self.e5.scores(normalize(text))) if self.e5 is not None else None
        return Components(self.ids, synonym_scores(self.bundle, self.idx, text), bm, tf, e5)


def fuse(c: Components, *, syn: bool, bm25: bool, sem: str | None, weights: dict[str, float]) -> list[str]:
    if syn and c.syn:
        ranked = sorted(c.syn.items(), key=lambda kv: (-kv[1], kv[0]))
        head = [p for p, _ in ranked]
        tail = [p for p in fuse(c, syn=False, bm25=bm25, sem=sem, weights=weights) if p not in head]
        return head + tail
    parts = []
    if bm25:
        parts.append((weights["bm25"], c.bm25))
    if sem == "e5" and c.e5 is not None:
        parts.append((weights["embedding"], c.e5))
    elif sem in ("tfidf", "e5"):
        parts.append((weights["embedding"], c.tfidf))
    if not parts:
        return list(c.ids)
    total = sum(w * s for w, s in parts) / sum(w for w, _ in parts)
    order = sorted(range(len(c.ids)), key=lambda i: (-total[i], c.ids[i]))
    return [c.ids[i] for i in order]


def method_table(has_e5: bool) -> dict[str, dict[str, Any]]:
    sem = "e5" if has_e5 else "tfidf"
    m: dict[str, dict[str, Any]] = {
        "bm25": dict(syn=False, bm25=True, sem=None),
        "tfidf_char": dict(syn=False, bm25=False, sem="tfidf"),
    }
    if has_e5:
        m["e5"] = dict(syn=False, bm25=False, sem="e5")
    m["hybrid"] = dict(syn=False, bm25=True, sem=sem)
    m["full"] = dict(syn=True, bm25=True, sem=sem)
    return m


ABLATIONS = {
    "full": dict(syn=True, bm25=True, sem="auto"),
    "- synonyms": dict(syn=False, bm25=True, sem="auto"),
    "- embedding": dict(syn=True, bm25=True, sem=None),
    "- bm25": dict(syn=True, bm25=False, sem="auto"),
    "chỉ synonyms": dict(syn=True, bm25=False, sem=None),
}


def score_rankings(rankings: list[list[str]], golds: list[str]) -> dict[str, float]:
    out = {f"recall@{k}": float(np.mean([recall_at_k(r, g, k) for r, g in zip(rankings, golds)])) for k in KS}
    out["mrr"] = float(np.mean([reciprocal_rank(r, g) for r, g in zip(rankings, golds)]))
    out["n"] = len(golds)
    return out


def run_retrieval(bundle: DataBundle, use_embedding: bool) -> dict[str, Any]:
    q = pd.read_csv(DATA / "queries.csv", dtype=str).fillna("")
    log = pd.read_csv(DATA / "portal_search_log.csv", dtype=str).fillna("")
    sc = Scorers(bundle, use_embedding)
    has_e5 = sc.e5 is not None
    weights = {k: float(v) for k, v in bundle.manifest.intent["weights"].items()}
    comps = {row.id: sc.components(row.text) for row in q.itertuples()}
    in_scope = q[q.intent_id != ""]
    rows, per_query = [], []
    methods = method_table(has_e5)
    for split in ("dev", "test", "all"):
        sub = in_scope if split == "all" else in_scope[in_scope.split == split]
        for name, cfg in methods.items():
            ranks = [fuse(comps[r.id], weights=weights, **cfg) for r in sub.itertuples()]
            rows.append({"split": split, "method": name, **score_rankings(ranks, list(sub.intent_id))})
            if split == "test":
                for r, rk in zip(sub.itertuples(), ranks):
                    per_query.append({"id": r.id, "text": r.text, "gold": r.intent_id, "method": name,
                                      "top1": rk[0], "correct": rk[0] == r.intent_id, "source": r.source})
        # Baseline Cổng DVC: chỉ trên truy vấn có trong nhật ký tìm kiếm.
        logged = sub[sub.text.isin(log.keyword)]
        if len(logged):
            lk = log.set_index("keyword")
            ranks = [[r.intent_id] if lk.loc[r.text, "relevant"] == "yes" else [] for r in logged.itertuples()]
            rows.append({"split": split, "method": "cong_dvc (n nhật ký)", **score_rankings(ranks, list(logged.intent_id))})
            for name, cfg in (("full trên cùng tập nhật ký", methods["full"]),):
                rk2 = [fuse(comps[r.id], weights=weights, **cfg) for r in logged.itertuples()]
                rows.append({"split": split, "method": name, **score_rankings(rk2, list(logged.intent_id))})
    res = pd.DataFrame(rows)
    res.to_csv(RESULTS / "rq1_retrieval.csv", index=False, float_format="%.4f")
    pd.DataFrame(per_query).to_csv(RESULTS / "rq1_per_query_test.csv", index=False)

    abl_rows = []
    test = in_scope[in_scope.split == "test"]
    for name, cfg in ABLATIONS.items():
        cfg = dict(cfg)
        if cfg["sem"] == "auto":
            cfg["sem"] = "e5" if has_e5 else "tfidf"
        ranks = [fuse(comps[r.id], weights=weights, **cfg) for r in test.itertuples()]
        abl_rows.append({"variant": name, **score_rankings(ranks, list(test.intent_id))})
    abl = pd.DataFrame(abl_rows)
    abl.to_csv(RESULTS / "rq1_ablation.csv", index=False, float_format="%.4f")

    # Ngoài phạm vi: tỷ lệ "nhận nhầm" (pipeline đầy đủ trả về một mục đích).
    from engine import detect_intent

    oos = q[q.intent_id == ""]
    false_accept = [detect_intent(bundle, t, use_llm=False)["intent_id"] for t in oos.text]
    oos_df = pd.DataFrame({"text": oos.text, "predicted": false_accept})
    oos_df.to_csv(RESULTS / "rq1_out_of_scope.csv", index=False)
    return {"retrieval": res, "ablation": abl, "per_query": pd.DataFrame(per_query), "has_e5": has_e5,
            "e5_error": sc.e5_error, "oos": oos_df}


# ----------------------------------------------------------- checklist ----

def _no_rules_plan(bundle: DataBundle, purpose_id: str) -> tuple[set[str], set[str]]:
    """Baseline 'không có bộ luật': mọi thủ tục mặc định của mục đích + mọi giấy tờ mặc định."""
    p = bundle.purposes[purpose_id]
    ctx = {**p.default_slots, "purpose": purpose_id}
    procs, docs = set(), set()
    for pp in p.procedures:
        if truthy(pp.include_when, ctx):
            procs.add(pp.code)
            ver = bundle.procedures[pp.code].active_version()
            docs |= {d.id for d in ver.documents if d.default_required}
    return procs, docs


def run_checklist(bundle: DataBundle) -> pd.DataFrame:
    rows = []
    for tc in bundle.testcases:
        e = tc.expected
        text_slots = extract_slots(bundle, tc.input_text, tc.purpose_id) if tc.input_text else {}
        systems: dict[str, tuple[set[str], set[str], float]] = {}
        full = evaluate(bundle, tc.purpose_id, {**text_slots, **apply_answers(bundle, tc.slots)})
        nc = evaluate(bundle, tc.purpose_id, text_slots)
        for name, plan in (("rules_full", full), ("rules_no_clarify", nc)):
            n_items = len(plan.checklist) + len(plan.procedures_required) + len(plan.counter_steps)
            cov = 1 - len(missing_sources(plan)) / max(n_items, 1)
            systems[name] = ({p.code for p in plan.procedures_required}, {c.doc_id for c in plan.checklist}, cov)
        procs, docs = _no_rules_plan(bundle, tc.purpose_id)
        systems["no_rules"] = (procs, docs, float("nan"))
        for name, (procs, docs, cov) in systems.items():
            req, notreq = set(e.docs_required), set(e.docs_not_required)
            rows.append({
                "case": tc.id, "system": name,
                "miss_rate": len(req - docs) / len(req) if req else np.nan,
                "over_rate": len(notreq & docs) / len(notreq) if notreq else np.nan,
                "proc_exact": float(procs == set(e.procedures_required)),
                "source_coverage": cov,
            })
    df = pd.DataFrame(rows)
    df.to_csv(RESULTS / "rq1_checklist_per_case.csv", index=False, float_format="%.4f")
    summary = df.groupby("system", sort=False)[["miss_rate", "over_rate", "proc_exact", "source_coverage"]].mean()
    llm = pd.read_csv(DATA / "llm_baseline.csv")
    if len(llm):
        summary.loc["llm_pho_thong (chấm tay)"] = [
            llm.docs_required_missed.mean(), llm.docs_not_required_requested.mean(), np.nan,
            llm.cited_source_correct.mean(),
        ]
    summary.to_csv(RESULTS / "rq1_checklist_summary.csv", float_format="%.4f")
    return summary


def run(use_embedding: bool = True) -> dict[str, Any]:
    bundle = load_bundle()
    out = run_retrieval(bundle, use_embedding)
    out["checklist"] = run_checklist(bundle)
    return out
