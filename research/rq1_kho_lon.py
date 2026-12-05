"""RQ1-B – Tìm đúng thủ tục trong KHO LỚN (12.361 thủ tục) từ câu hỏi đời thường.

Khác với `rq1.py` (chọn 1 trong 6 mục đích → gần trần), thí nghiệm này mô phỏng đúng bài toán của
ô tìm kiếm trên Cổng: tìm 1 thủ tục trong hơn 12 nghìn thủ tục.

Phương pháp
  M1 khớp nguyên cụm   – mô phỏng ô tìm kiếm của Cổng (chuỗi câu hỏi phải nằm nguyên trong tên)
  M2 BM25              – âm tiết + cặp âm tiết; bản không dấu dùng chỉ mục không dấu
  M3 theo nghĩa (e5)   – intfloat/multilingual-e5-small, tiền tố "query:"/"passage:"
  M4 kết hợp RRF       – Reciprocal Rank Fusion của M2 và M3
  M5 M4 + từ điển      – đẩy thủ tục có tên đời thường (folk_names trong data/procedures) xuất hiện
                         trong câu hỏi lên đầu. LẠC QUAN: từ điển và câu hỏi đều do nhóm/AI viết.
Mỗi câu chạy 2 biến thể: có dấu và không dấu (người dùng gõ "sao y bang dai hoc").
Chỉ số: Hit@1/5/10, MRR@10, tỷ lệ 0 kết quả, khoảng tin cậy 95% bootstrap cho Hit@5.

Dữ liệu
  Kho  : HungBB/egov-bot-data (HuggingFace) – file toan_bo_du_lieu_final.json. KHÔNG đưa vào repo
         (không ghi giấy phép). Tải bằng: python research/scripts/download_hf_egov.py
  Đáp án: research/data/rq1b_gold.csv – mọi biến thể địa phương của đúng thủ tục (theo URL nguồn)
  Câu hỏi: research/data/rq1b_queries.csv (thu_tuc_dung = mã thủ tục hoặc mã mục đích XIN_VIEC/NHAP_HOC)

Chạy (từ thư mục gốc repo):
  python research/rq1_kho_lon.py --corpus data/.cache/hf_egov/toan_bo_du_lieu_final.json
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import random
import re
import sys
import time
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RDATA = ROOT / "research" / "data"
K = 10
METHODS = ["M1_khop_nguyen_cum", "M2_BM25", "M3_theo_nghia_e5", "M4_ket_hop_RRF", "M5_ket_hop_tu_dien"]


# ---------------------------------------------------------------- xử lý chữ
def norm(s: str) -> str:
    s = unicodedata.normalize("NFC", s.lower())
    return re.sub(r"[^\w\s]", " ", s)


def fold(s: str) -> str:
    """Bỏ dấu tiếng Việt."""
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return s.replace("đ", "d").replace("Đ", "D")


def toks(s: str, folded: bool = False) -> list[str]:
    s = norm(s)
    if folded:
        s = fold(s)
    w = s.split()
    return w + [a + "_" + b for a, b in zip(w, w[1:])]


def squash(s: str, folded: bool = False) -> str:
    s = " ".join(norm(s).split())
    return fold(s) if folded else s


# ---------------------------------------------------------------- BM25
class BM25:
    def __init__(self, docs: list[list[str]], k1: float = 1.5, b: float = 0.75) -> None:
        self.k1, self.b = k1, b
        self.tf = [Counter(d) for d in docs]
        self.dl = np.array([len(d) for d in docs], dtype=float)
        self.avg = self.dl.mean()
        df = Counter(t for d in self.tf for t in d)
        n = len(docs)
        self.idf = {t: math.log(1 + (n - c + 0.5) / (c + 0.5)) for t, c in df.items()}
        self.inv: dict[str, list[int]] = defaultdict(list)
        for i, d in enumerate(self.tf):
            for t in d:
                self.inv[t].append(i)

    def scores(self, q: list[str]) -> np.ndarray:
        sc = np.zeros(len(self.tf))
        for t in set(q):
            if t not in self.idf:
                continue
            for i in self.inv[t]:
                f = self.tf[i][t]
                sc[i] += self.idf[t] * f * (self.k1 + 1) / (f + self.k1 * (1 - self.b + self.b * self.dl[i] / self.avg))
        return sc


def rank_full(sc: np.ndarray, depth: int = 100, positive_only: bool = False) -> list[int]:
    depth = min(depth, len(sc))
    idx = np.argpartition(-sc, depth - 1)[:depth]
    idx = idx[np.argsort(-sc[idx], kind="stable")]
    return [int(i) for i in idx if not positive_only or sc[i] > 0]


def rrf(*rankings: list[int], k: int = 60, depth: int = 100) -> list[int]:
    sc: dict[int, float] = defaultdict(float)
    for r in rankings:
        for rank, i in enumerate(r[:depth]):
            sc[i] += 1 / (k + rank + 1)
    return [i for i, _ in sorted(sc.items(), key=lambda x: -x[1])][:K]


def hit_metrics(rank: list[int], gold: set[int]) -> dict[str, float | int | str]:
    pos = next((r for r, i in enumerate(rank) if i in gold), None)
    return {"hit1": int(pos == 0), "hit5": int(pos is not None and pos < 5), "hit10": int(pos is not None and pos < 10),
            "rr": 0.0 if pos is None else 1 / (pos + 1), "zero": int(len(rank) == 0), "pos": "" if pos is None else pos + 1}


def bootstrap_ci(xs: list[int], n: int = 2000, rng: np.random.Generator | None = None) -> tuple[float, float]:
    rng = rng or np.random.default_rng(42)
    a = np.asarray(xs)
    bs = rng.choice(a, size=(n, len(a)), replace=True).mean(axis=1)
    return float(np.percentile(bs, 2.5)), float(np.percentile(bs, 97.5))


def load_folk_names() -> dict[str, list[str]]:
    """folk_names của bộ luật, khóa theo mã thủ tục chính thức (bỏ qua thủ tục chưa có mã)."""
    import yaml

    out: dict[str, list[str]] = {}
    for p in sorted((ROOT / "data" / "procedures").glob("*.yaml")):
        y = yaml.safe_load(p.read_text(encoding="utf-8"))
        code = y.get("official_code")
        if code:
            out[str(code)] = [str(f) for f in y.get("folk_names") or []]
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--corpus", default=str(ROOT / "data/.cache/hf_egov/toan_bo_du_lieu_final.json"))
    ap.add_argument("--out", default=str(ROOT / "research/results"))
    ap.add_argument("--cache", default=str(ROOT / "data/.cache"))
    ap.add_argument("--model", default="intfloat/multilingual-e5-small")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    random.seed(args.seed)
    np.random.seed(args.seed)
    rng = np.random.default_rng(args.seed)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    cache = Path(args.cache)
    cache.mkdir(parents=True, exist_ok=True)

    corpus = json.load(open(args.corpus, encoding="utf-8"))
    titles = [(r.get("ten_thu_tuc") or "").strip() for r in corpus]
    url2idx = {r["nguon"]: i for i, r in enumerate(corpus)}
    gold: dict[str, set[int]] = defaultdict(set)
    for g in csv.DictReader(open(RDATA / "rq1b_gold.csv", encoding="utf-8")):
        gold[g["ma_thu_tuc"]].add(url2idx[g["nguon"]])
    life = json.load(open(RDATA / "rq1b_life_events.json", encoding="utf-8"))
    folk = load_folk_names()
    queries = list(csv.DictReader(open(RDATA / "rq1b_queries.csv", encoding="utf-8")))
    proc_q = [q for q in queries if q["thu_tuc_dung"] in gold]
    life_q = [q for q in queries if q["thu_tuc_dung"] in life]
    print(f"kho={len(corpus)} | câu theo thủ tục={len(proc_q)} | câu theo mục đích={len(life_q)} | "
          f"số bản ghi đúng/thủ tục={ {k: len(v) for k, v in gold.items()} } | từ điển cho {sorted(folk)}")

    # M1
    sq_titles = {False: [squash(t) for t in titles], True: [squash(t, True) for t in titles]}

    def exact_phrase(q: str, folded: bool) -> list[int]:
        qn = squash(q, folded)
        hits = [i for i, t in enumerate(sq_titles[folded]) if qn and qn in t]
        hits.sort(key=lambda i: len(titles[i]))
        return hits[:K]

    # M2
    bm25 = {False: BM25([toks(t) for t in titles]), True: BM25([toks(t, True) for t in titles])}

    # M3
    from sentence_transformers import SentenceTransformer

    t0 = time.time()
    model = SentenceTransformer(args.model, device="cpu")
    emb_path = cache / f"rq1b_emb_{args.model.replace('/', '_')}_{len(titles)}.npy"
    if emb_path.exists():
        emb = np.load(emb_path)
    else:
        emb = model.encode(["passage: " + t for t in titles], batch_size=128, normalize_embeddings=True,
                           show_progress_bar=True)
        np.save(emb_path, emb)
    print(f"embedding {emb.shape} trong {time.time() - t0:.0f}s")

    def dense(q: str) -> np.ndarray:
        return emb @ model.encode(["query: " + q], normalize_embeddings=True)[0]

    # M5
    def alias_boost(q: str, ranking: list[int], folded: bool) -> tuple[list[int], list[str]]:
        qn = squash(q, folded)
        codes = []
        for code, names in folk.items():
            if code not in gold:
                continue
            for a in names:
                an = squash(a, folded)
                if an and an != qn and an in qn:  # bỏ alias trùng khít câu hỏi để giảm rò rỉ
                    codes.append(code)
                    break
        boosted = [i for c in codes for i in sorted(gold[c], key=lambda i: len(titles[i]))]
        res: list[int] = []
        for i in boosted + ranking:
            if i not in res:
                res.append(i)
        return res[:K], codes

    rows, agg = [], defaultdict(lambda: defaultdict(list))
    for variant, folded in (("co_dau", False), ("khong_dau", True)):
        for q in proc_q:
            text = fold(q["cau_hoi"]) if folded else q["cau_hoi"]
            g = gold[q["thu_tuc_dung"]]
            b = bm25[folded].scores(toks(text, folded))
            d = dense(text)
            r_b, r_d = rank_full(b, positive_only=True), rank_full(d)
            hyb = rrf(r_b, r_d)
            m5, codes = alias_boost(text, hyb, folded)
            ranks = {"M1_khop_nguyen_cum": exact_phrase(text, folded), "M2_BM25": r_b[:K], "M3_theo_nghia_e5": r_d[:K],
                     "M4_ket_hop_RRF": hyb, "M5_ket_hop_tu_dien": m5}
            for m in METHODS:
                mt = hit_metrics(ranks[m], g)
                for k_, v in mt.items():
                    if k_ != "pos":
                        agg[(variant, m)][k_].append(v)
                rows.append({"bien_the": variant, "id": q["id"], "cau_hoi": text, "thu_tuc_dung": q["thu_tuc_dung"],
                             "phuong_phap": m, "vi_tri_dung_dau_tien": mt["pos"],
                             "top1": titles[ranks[m][0]][:140] if ranks[m] else "(0 kết quả)",
                             "tu_dien_kich_hoat": ";".join(codes) if m == "M5_ket_hop_tu_dien" else ""})

    summary = []
    for (variant, m), d in agg.items():
        lo, hi = bootstrap_ci(d["hit5"], rng=rng)
        summary.append({"bien_the": variant, "phuong_phap": m, "n": len(d["hit1"]),
                        "Hit@1": round(float(np.mean(d["hit1"])), 3), "Hit@5": round(float(np.mean(d["hit5"])), 3),
                        "Hit@5_CI95": f"[{lo:.2f}, {hi:.2f}]", "Hit@10": round(float(np.mean(d["hit10"])), 3),
                        "MRR@10": round(float(np.mean(d["rr"])), 3), "ty_le_0_ket_qua": round(float(np.mean(d["zero"])), 3)})

    # Câu theo mục đích: bao nhiêu thủ tục của gói xuất hiện trong top-10 (không có từ điển mục đích).
    life_rows = []
    for q in life_q:
        codes = life[q["thu_tuc_dung"]]
        b = bm25[False].scores(toks(q["cau_hoi"]))
        d = dense(q["cau_hoi"])
        r_b, r_d = rank_full(b, positive_only=True), rank_full(d)
        for m, r in {"M1_khop_nguyen_cum": exact_phrase(q["cau_hoi"], False), "M2_BM25": r_b[:K],
                     "M3_theo_nghia_e5": r_d[:K], "M4_ket_hop_RRF": rrf(r_b, r_d)}.items():
            found = sum(1 for c in codes if any(i in gold[c] for i in r))
            life_rows.append({"id": q["id"], "cau_hoi": q["cau_hoi"], "phuong_phap": m,
                              "so_thu_tuc_trong_goi": len(codes), "tim_thay_trong_top10": found})

    def dump(name: str, data: list[dict]) -> None:
        with open(out / name, "w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=list(data[0].keys()))
            w.writeheader()
            w.writerows(data)

    dump("rq1b_kho_lon_metrics.csv", summary)
    dump("rq1b_kho_lon_per_query.csv", rows)
    dump("rq1b_kho_lon_life_event.csv", life_rows)
    json.dump({"model": args.model, "seed": args.seed, "kho": len(corpus), "n_cau_thu_tuc": len(proc_q),
               "n_cau_muc_dich": len(life_q), "K": K, "thoi_gian": time.strftime("%Y-%m-%d %H:%M")},
              open(out / "rq1b_run_config.json", "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    for s in summary:
        print(s)
    for r in life_rows:
        print(r)


if __name__ == "__main__":
    main()
