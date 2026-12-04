"""`make eval` → chạy lại toàn bộ thực nghiệm DSC, ghi research/results/*.csv, figures/*.png,
và phần tự sinh của error_analysis.md. NO_EMBEDDING=1 để bỏ baseline embedding."""

from __future__ import annotations

import os
import sys
from datetime import datetime

import pandas as pd

from . import rq1, rq2_rq3
from .common import FIGURES, RESULTS, ROOT, ensure_dirs, grouped_bars, hbars, set_seed

METHOD_LABEL = {
    "cong_dvc (n nhật ký)": "Cổng DVC",
    "full trên cùng tập nhật ký": "Đầy đủ (cùng tập)",
    "bm25": "BM25",
    "tfidf_char": "TF-IDF ký tự",
    "e5": "Embedding e5",
    "hybrid": "Hybrid",
    "full": "Synonyms + hybrid",
}


def figures(r1: dict, r23: dict) -> None:
    ret = r1["retrieval"]
    test = ret[ret.split == "test"]
    test = test[~test.method.str.contains("nhật ký|cùng tập")]
    cats = [METHOD_LABEL.get(m, m) for m in test.method]
    grouped_bars(FIGURES / "rq1_recall_by_method.png", cats,
                 {"Recall@1": list(test["recall@1"]), "Recall@3": list(test["recall@3"]), "MRR": list(test["mrr"])},
                 f"RQ1 – Chọn đúng mục đích trên tập test (n={int(test.n.iloc[0])})", "Tỷ lệ")
    log = ret[(ret.split == "all") & ret.method.str.contains("nhật ký|cùng tập")]
    if len(log):
        grouped_bars(FIGURES / "rq1_portal_vs_system.png", [METHOD_LABEL[m] for m in log.method],
                     {"Recall@1": list(log["recall@1"])},
                     f"Cổng DVC vs hệ thống trên các từ khóa đã thử (n={int(log.n.iloc[0])})", "Recall@1")
    abl = r1["ablation"]
    hbars(FIGURES / "rq1_ablation.png", list(abl.variant), list(abl["recall@1"]),
          "Ablation – Recall@1 trên tập test", "Recall@1")
    cl = r1["checklist"]
    grouped_bars(FIGURES / "rq1_checklist.png", list(cl.index),
                 {"Tỷ lệ bỏ sót giấy tờ bắt buộc": list(cl.miss_rate.fillna(0)),
                  "Tỷ lệ yêu cầu thừa": list(cl.over_rate.fillna(0))},
                 f"Checklist trên {len(r1['checklist'])} hệ thống × bộ TestCase (thấp hơn = tốt hơn)", "Tỷ lệ")
    jac = r23["rq2"]["jaccard"]
    by = jac.groupby("intent_id").jaccard.mean().sort_values(ascending=False)
    hbars(FIGURES / "rq2_jaccard_by_intent.png", list(by.index), list(by.values),
          "RQ2 – Độ trùng từ giữa câu hỏi và tên chính thức (Jaccard TB)", "Jaccard (0 = không chung từ nào)")


def error_analysis(r1: dict) -> str:
    pq = r1["per_query"]
    wrong = pq[(pq.method == "full") & (~pq.correct)]
    lines = [
        "<!-- TỰ SINH bởi research/run_all.py – phần dưới dòng 'Nhận xét của nhóm' do nhóm viết tay -->",
        f"# Phân tích lỗi (tự sinh {datetime.now():%d.%m.%Y %H:%M})",
        "",
        f"Pipeline đầy đủ sai {len(wrong)}/{len(pq[pq.method == 'full'])} truy vấn test.",
        "",
        "| Truy vấn | Nhãn đúng | Dự đoán | Nguyên nhân (nhóm điền) |",
        "|---|---|---|---|",
    ]
    for r in wrong.head(10).itertuples():
        lines.append(f"| {r.text} | {r.gold} | {r.top1} | |")
    bm = pq[(pq.method == "bm25") & (~pq.correct)]
    lines += ["", f"BM25 thuần sai {len(bm)} truy vấn; ví dụ:", ""]
    lines += [f"- “{r.text}” → {r.top1} (đúng: {r.gold})" for r in bm.head(10).itertuples()]
    oos = r1["oos"]
    lines += ["", "Truy vấn ngoài phạm vi bị nhận nhầm:", ""]
    lines += [f"- “{r.text}” → {r.predicted}" for r in oos.itertuples() if isinstance(r.predicted, str) and r.predicted]
    nc = pd.read_csv(RESULTS / "rq1_checklist_per_case.csv")
    miss = nc[(nc.system == "rules_no_clarify") & ((nc.miss_rate > 0) | (nc.over_rate > 0))]
    lines += ["", f"Bỏ câu hỏi làm rõ: {len(miss)} TestCase sai checklist: {', '.join(miss.case)}", ""]
    return "\n".join(lines)


def main() -> int:
    set_seed()
    ensure_dirs()
    use_emb = os.getenv("NO_EMBEDDING") != "1"
    r1 = rq1.run(use_embedding=use_emb)
    r23 = rq2_rq3.run()
    figures(r1, r23)
    auto = error_analysis(r1)
    path = ROOT / "error_analysis.md"
    manual = ""
    if path.exists():
        txt = path.read_text(encoding="utf-8")
        if "## Nhận xét của nhóm" in txt:
            manual = txt[txt.index("## Nhận xét của nhóm"):]
    path.write_text(auto + "\n" + (manual or "## Nhận xét của nhóm\n\n(Nhóm viết nguyên nhân cho từng lỗi ở đây.)\n"),
                    encoding="utf-8")

    pd.set_option("display.width", 140)
    print("== RQ1 truy xuất ==")
    print(r1["retrieval"].to_string(index=False))
    if not r1["has_e5"]:
        print(f"(Bỏ qua embedding e5: {r1['e5_error'] or 'NO_EMBEDDING=1'}) – dùng TF-IDF ký tự thay thế.")
    print("\n== Ablation (test) ==")
    print(r1["ablation"].to_string(index=False))
    print("\n== Checklist ==")
    print(r1["checklist"].to_string())
    print("\n== RQ2 Cổng ==")
    print(r23["rq2"]["portal"].to_string())
    print("\n== RQ3 ==")
    print(r23["rq3"]["procedures"].to_string(index=False))
    print(f"kappa: {r23['rq3']['kappa']} (số dòng gán nhãn: {r23['rq3']['labels_n']})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
