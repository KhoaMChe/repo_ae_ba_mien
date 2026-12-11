"""Tổng hợp kết quả kiểm thử KIỂM TRA NỘI DUNG ĐIỀN → research/results/fill_bench_summary.md.

Đầu vào: data/.cache/fill_bench/results/*.json (do web/e2e/fill-bench.spec.ts ghi).
Chạy:    python research/scripts/summarize_fill_bench.py
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "data/.cache/fill_bench/results"
OUT = ROOT / "research/results/fill_bench_summary.md"

PROBLEM = {"thieu", "sai_dinh_dang", "nham_o"}


def main() -> None:
    rows = sorted((json.loads(p.read_text(encoding="utf-8")) for p in SRC.glob("*.json")), key=lambda r: r["id"])
    scored = [r for r in rows if r["scored"]]
    checks = [(r, eid, ok) for r in scored for eid, ok in r["expect"].items()]
    hit = [c for c in checks if c[0]["statuses"].get(c[1]) in c[2]]
    # Báo nhầm: ô điền đúng (mong đợi "dat") nhưng hệ thống báo cần sửa – gây phiền, làm mất tin tưởng.
    good = [c for c in checks if "dat" in c[2]]
    false_alarm = [c for c in good if c[0]["statuses"].get(c[1]) in PROBLEM]
    # Bỏ sót: ô có lỗi cài sẵn nhưng hệ thống báo đạt – nguy hiểm nhất (người dân nộp hồ sơ thiếu).
    bad = [c for c in checks if set(c[2]) & PROBLEM]
    missed = [c for c in bad if c[0]["statuses"].get(c[1]) == "dat"]
    ms = sorted(r["ms"] for r in rows) or [0]
    lines = [
        "# Kiểm thử kiểm tra nội dung điền (ảnh tờ khai đã điền, nhiều trang)",
        "",
        f"{len(scored)} ca chấm điểm ({sum(len(r['files']) for r in scored)} ảnh), sinh bằng "
        "`research/scripts/gen_fill_bench.py`: điền chữ đánh máy vào đúng trang mẫu chính thức",
        "(TT 101/2026/TT-BCA bản quét; TT 25/2026/TT-BYT), chạy qua quy trình thật trên Chromium: thêm nhiều ảnh →",
        "OCR tesseract.js (vie) → đối chiếu mẫu → kiểm tra từng ô (`web/lib/fillCheck.ts`).",
        "",
        "| Chỉ số | Kết quả |",
        "|---|---|",
        f"| **Ca đạt / tổng số ca** | **{sum(r['pass'] for r in scored)}/{len(scored)}** |",
        f"| Ô được chấm đúng trạng thái | {len(hit)}/{len(checks)} |",
        f"| Ô có lỗi cài sẵn bị báo nhầm là “đạt” (nguy hiểm nhất) | {len(missed)}/{len(bad)} |",
        f"| Ô điền đúng bị báo nhầm “cần sửa” | {len(false_alarm)}/{len(good)} |",
        f"| Ô điền đúng nhưng OCR đọc chưa rõ → “nên xem lại” | "
        f"{sum(1 for c in good if c[0]['statuses'].get(c[1]) == 'luu_y')}/{len(good)} |",
        f"| Thời gian mỗi ca (trung vị / lớn nhất) | {ms[len(ms) // 2] / 1000:.0f}s / {ms[-1] / 1000:.0f}s |",
        "",
        "| Ca | Mô tả | Số ảnh | Kết luận mẫu | Thiếu trang | Mục cần sửa | Đạt | Ô sai trạng thái |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for r in rows:
        mark = ("Đạt" if r["pass"] else "**KHÔNG**") if r["scored"] else "(đo giới hạn)"
        lines.append(f"| {r['id']} | {r['desc']} | {len(r['files'])} | {r['got_verdict']} | {r['got_missing'] or '–'} | "
                     f"{r['got_problems'] or '–'} | {mark} | {'; '.join(r['wrong']) or '–'} |")
    hand = [r for r in rows if not r["scored"]]
    for r in hand:
        st = r["statuses"]
        read = sum(1 for v in st.values() if v == "dat")
        lines += ["", f"**{r['id']} – chữ kiểu viết tay:** {read}/{len(st)} ô đọc được là “đạt”; trạng thái: "
                  + ", ".join(f"{k}={v}" for k, v in sorted(st.items())) + "."]
    lines += [
        "",
        "Giới hạn: chữ điền là chữ đánh máy trên nền trắng (như điền bằng máy tính rồi in); ảnh là bản quét, chưa",
        "phải ảnh chụp điện thoại. Chữ viết tay: tesseract đọc kém – hệ thống báo “chưa đọc rõ, tự kiểm tra” thay vì",
        "kết luận. Ô đánh dấu (□), chữ ký, con dấu không kiểm tra được – hiển thị trong mục “Ông/Bà tự kiểm tra”.",
    ]
    OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines[:14]))


if __name__ == "__main__":
    main()
