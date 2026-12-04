"""RQ2 – khoảng cách ngôn ngữ dân gian ↔ tên chính thức; RQ3 – chất lượng dữ liệu công khai."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from engine import load_bundle
from engine.loader import DataBundle
from engine.normalize import normalize

from .common import DATA, RESULTS, jaccard


def _syll(text: str) -> set[str]:
    return set(normalize(text).split())


def run_rq2(bundle: DataBundle) -> dict[str, Any]:
    log = pd.read_csv(DATA / "portal_search_log.csv", dtype=str).fillna("")
    q = pd.read_csv(DATA / "queries.csv", dtype=str).fillna("")

    def official_for(intent: str) -> str | None:
        p = bundle.purposes.get(intent)
        if p is None or p.kind != "thu_tuc":
            return None
        return bundle.procedures[p.procedures[0].code].official_name

    # Jaccard câu hỏi ↔ tên chính thức (chỉ mục đích kiểu thủ tục).
    rows = []
    for r in q.itertuples():
        off = official_for(r.intent_id)
        if off:
            rows.append({"id": r.id, "text": r.text, "intent_id": r.intent_id, "official_name": off,
                         "jaccard": jaccard(_syll(r.text), _syll(off)), "source": r.source})
    jac = pd.DataFrame(rows)
    jac.to_csv(RESULTS / "rq2_jaccard.csv", index=False, float_format="%.4f")

    # Nhật ký Cổng: phân loại truy vấn "kiểu chính thức" (Jaccard ≥ 0.5) vs "dân gian".
    log["jaccard_official"] = [
        jaccard(_syll(k), _syll(official_for(i) or "")) for k, i in zip(log.keyword, log.intent_id)
    ]
    # "Kiểu chính thức": ≥ 80% âm tiết của từ khóa nằm trong tên chính thức (tên chính thức rất dài nên
    # Jaccard luôn nhỏ – dùng độ bao phủ thay thế).
    log["bao_phu_ten_chinh_thuc"] = [
        len(_syll(k) & _syll(official_for(i) or "")) / max(len(_syll(k)), 1) for k, i in zip(log.keyword, log.intent_id)
    ]
    log["kieu"] = np.where(log.bao_phu_ten_chinh_thuc >= 0.8, "chinh_thuc", "dan_gian")
    log["n_results"] = log.n_results.astype(int)
    log["zero"] = log.n_results == 0
    log["dung"] = log.relevant == "yes"
    summary = log.groupby("kieu").agg(n=("keyword", "size"), ty_le_0_ket_qua=("zero", "mean"),
                                      ty_le_dung=("dung", "mean"))
    summary.to_csv(RESULTS / "rq2_portal_zero_rate.csv", float_format="%.4f")
    log.to_csv(RESULTS / "rq2_portal_log_annotated.csv", index=False, float_format="%.4f")

    # Bảng đối chiếu từ dân gian → tên chính thức (từ kho dữ liệu đã duyệt).
    mapping = [{"tu_dan_gian": f, "ma_thu_tuc": p.official_code or p.code, "ten_chinh_thuc": p.official_name,
                "jaccard": jaccard(_syll(f), _syll(p.official_name))}
               for p in bundle.procedures.values() for f in p.folk_names]
    mp = pd.DataFrame(mapping)
    mp.to_csv(RESULTS / "rq2_folk_to_official.csv", index=False, float_format="%.4f")
    return {"jaccard": jac, "portal": summary, "mapping": mp}


def run_rq3(bundle: DataBundle) -> dict[str, Any]:
    rows = []
    for p in bundle.procedures.values():
        v = p.active_version()
        raw = v.raw_components
        rows.append({
            "code": p.code,
            "thieu_thoi_gian_giai_quyet": v.processing_time.strip().lower() in {"không có thông tin", ""}
            or "cần xác minh" in v.processing_time.lower(),
            "mau_thuan_hinh_thuc_nop": p.data_conflict,
            "so_dong_thanh_phan_goc": len(raw) if raw else None,
            "ty_le_co_bat_buoc_false": (np.mean([c.mandatory_flag is False for c in raw]) if raw else None),
            "so_muc_can_xac_minh": sum(
                [d.needs_verification for d in v.documents] + [r.needs_verification for r in v.rules]
                + [f.needs_verification for f in v.fees]),
            "ma_tthc_chua_xac_minh": p.official_code is None,
        })
    proc = pd.DataFrame(rows)
    proc.to_csv(RESULTS / "rq3_procedure_quality.csv", index=False)

    lab = pd.read_csv(DATA / "components_labels.csv", dtype=str).fillna("")
    out: dict[str, Any] = {"procedures": proc, "labels_n": len(lab), "kappa": None, "label_dist": None}
    both = lab[(lab.label_a != "") & (lab.label_b != "")]
    if len(both):
        from sklearn.metrics import cohen_kappa_score

        out["kappa"] = float(cohen_kappa_score(both.label_a, both.label_b))
        agreed = both[both.label_a == both.label_b]
        out["label_dist"] = agreed.label_a.value_counts(normalize=True)
        out["label_dist"].to_csv(RESULTS / "rq3_label_distribution.csv", float_format="%.4f")
    with open(RESULTS / "rq3_kappa.txt", "w", encoding="utf-8") as f:
        f.write(f"so_dong_gan_nhan={len(both)}\nkappa={out['kappa']}\n")
    return out


def run() -> dict[str, Any]:
    b = load_bundle()
    return {"rq2": run_rq2(b), "rq3": run_rq3(b)}
