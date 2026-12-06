"""Tổng hợp kết quả bộ kiểm thử độ ổn định đối chiếu giấy tờ → research/results/doc_bench_*.

Đầu vào: data/.cache/doc_bench/results/*.json (do web/e2e/doc-bench.spec.ts ghi).
Đầu ra:  research/results/doc_bench_results.csv, research/results/doc_bench_summary.md
Chạy:    python research/scripts/summarize_doc_bench.py [nhãn-lần-chạy]
"""

from __future__ import annotations

import csv
import json
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BENCH = sys.argv[2] if len(sys.argv) > 2 else "doc_bench"
SRC = ROOT / "data/.cache" / BENCH / "results"
OUT = ROOT / "research/results"
SUFFIX = "" if BENCH == "doc_bench" else "_" + BENCH.replace("doc_bench_", "")


def main() -> None:
    label = sys.argv[1] if len(sys.argv) > 1 else "chạy"
    rows = [json.loads(p.read_text(encoding="utf-8")) for p in sorted(SRC.glob("*.json"))]
    rows.sort(key=lambda r: r["id"])
    OUT.mkdir(parents=True, exist_ok=True)
    with open(OUT / f"doc_bench_results{SUFFIX}.csv", "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["id", "nhom", "mo_ta", "mau_can", "chap_nhan", "ket_luan", "doc_duoc", "ky_hieu_doc_duoc",
                    "chat_luong_can_gan_co", "chat_luong_bo_sot", "dat", "thoi_gian_ms"])
        for r in rows:
            w.writerow([r["id"], r["group"], r["desc"], r["template"], "|".join(r["accept"]), r["verdict"],
                        r["found"], r["code"], "|".join(r["quality_expected_fail"]), "|".join(r["quality_missed"]),
                        int(r["pass"]), r["ms"]])

    # Chỉ số an toàn: báo Đúng mẫu cho giấy KHÔNG đúng mẫu (nguy hiểm nhất) và báo sai mẫu cho giấy đúng.
    wrong_doc = [r for r in rows if "khop_mau" not in r["accept"]]
    right_doc = [r for r in rows if "khop_mau" in r["accept"]]
    false_accept = [r for r in wrong_doc if r["verdict"] == "khop_mau"]
    false_reject = [r for r in right_doc if r["verdict"] in ("mau_khac", "mau_cu")]
    good_photo = [r for r in rows if r["accept"] == ["khop_mau"]]
    good_ok = [r for r in good_photo if r["verdict"] == "khop_mau"]
    good_flagged = [r for r in good_photo if not all(r["quality"].values())]

    by_group: dict[str, list[dict]] = defaultdict(list)
    for r in rows:
        by_group[r["group"]].append(r)
    ms = sorted(r["ms"] for r in rows)
    lines = [
        f"# Kiểm thử độ ổn định – đối chiếu giấy tờ ({label})",
        "",
        f"{len(rows)} ảnh mô phỏng chụp điện thoại (`research/scripts/gen_doc_bench.py`"
        + (", seed 42)" if BENCH == "doc_bench" else " --held-out, seed 2027, tham số xáo ngẫu nhiên)")
        + ", chạy qua quy trình thật",
        "trên trình duyệt Chromium: chất lượng ảnh → OCR tesseract.js (vie) → đối chiếu mẫu `data/templates/`.",
        "",
        "| Chỉ số | Kết quả |",
        "|---|---|",
        f"| **Đạt / tổng số ca** | **{sum(r['pass'] for r in rows)}/{len(rows)}** |",
        f"| Báo nhầm “Đúng mẫu” cho giấy sai mẫu / mẫu cũ / giấy khác (nguy hiểm nhất) | {len(false_accept)}/{len(wrong_doc)} |",
        f"| Báo nhầm “sai mẫu / mẫu cũ” cho giấy đúng mẫu | {len(false_reject)}/{len(right_doc)} |",
        f"| Ảnh đúng mẫu, chụp điều kiện thường gặp → nhận đúng | {len(good_ok)}/{len(good_photo)} |",
        f"| Ảnh tốt bị gắn cờ chất lượng nhầm (làm phiền người dùng) | {len(good_flagged)}/{len(good_photo)}"
        + (f" ({', '.join(r['id'] + ':' + ','.join(k for k, v in r['quality'].items() if not v) for r in good_flagged)})" if good_flagged else "")
        + " |",
        f"| Thời gian xử lý mỗi ảnh (trung vị / lớn nhất) | {ms[len(ms) // 2] / 1000:.1f}s / {ms[-1] / 1000:.1f}s |",
        "",
        "| Nhóm | Đạt |",
        "|---|---|",
    ]
    for g, rs in by_group.items():
        lines.append(f"| {g} | {sum(r['pass'] for r in rs)}/{len(rs)} |")
    lines += ["", "## Chi tiết", "", "| Ca | Mô tả | Mong đợi | Kết luận | Đọc được | Đạt |", "|---|---|---|---|---|---|"]
    for r in rows:
        exp = " / ".join(r["accept"])
        extra = f" (thiếu cờ: {', '.join(r['quality_missed'])})" if r["quality_missed"] else ""
        lines.append(f"| {r['id']} | {r['desc']} | {exp} | {r['verdict']}{extra} | {r['found']} | "
                     f"{'Đạt' if r['pass'] else '**KHÔNG**'} |")
    lines += ["", "Giới hạn: ảnh mô phỏng từ bản quét, chưa phải ảnh chụp thật; ca “mẫu cũ” là giả lập (sửa ký hiệu",
              "trên mẫu mới). Cần bổ sung ảnh chụp thật bằng nhiều loại điện thoại trước khi kết luận cho người dùng."]
    (OUT / f"doc_bench_summary{SUFFIX}.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines[:20]))


if __name__ == "__main__":
    main()
