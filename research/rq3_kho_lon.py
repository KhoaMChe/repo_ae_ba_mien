"""RQ3-B – Chất lượng dữ liệu thủ tục công khai trên KHO LỚN (12.361 thủ tục, Cổng cũ).

Bổ sung cho `rq2_rq3.py` (chỉ 5 thủ tục của gói): đo trên toàn bộ kho các lỗi có thể đếm tự động –
trường bỏ trống / "không có thông tin", phí bỏ trống ("Phí: ."), thành phần hồ sơ có nhánh điều kiện
("trường hợp"), biến thể địa phương trong tên thủ tục.

Kho: HungBB/egov-bot-data (HuggingFace) – KHÔNG đưa vào repo (không ghi giấy phép).
Chạy: python research/rq3_kho_lon.py --corpus data/.cache/hf_egov/toan_bo_du_lieu_final.json
"""

from __future__ import annotations

import argparse
import collections
import csv
import json
import re
import statistics
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EMPTY = {"", "không có thông tin", "không quy định"}
VARIANT = re.compile(r"\(([^)]*)\)\s*$")


def is_empty(v: object) -> bool:
    return str(v or "").strip().lower() in EMPTY


def n_items(text: str | None) -> int:
    """Đếm sơ bộ số dòng giấy tờ: tách theo xuống dòng / dấu chấm phẩy / gạch đầu dòng."""
    return len([p for p in re.split(r"\n|;|(?:^|\s)[-+•]\s", text or "") if p.strip()])


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--corpus", default=str(ROOT / "data/.cache/hf_egov/toan_bo_du_lieu_final.json"))
    ap.add_argument("--out", default=str(ROOT / "research/results/rq3_kho_lon_quality.json"))
    args = ap.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")

    rows = json.load(open(args.corpus, encoding="utf-8"))
    n = len(rows)
    gold = list(csv.DictReader(open(ROOT / "research/data/rq1b_gold.csv", encoding="utf-8")))
    fields = list(rows[0].keys())
    empty = {k: sum(is_empty(r.get(k)) for r in rows) for k in fields}
    stats = {
        "nguon": "HungBB/egov-bot-data – toan_bo_du_lieu_final.json (Cổng DVC cũ, bên thứ ba thu thập)",
        "so_thu_tuc": n,
        "truong_rong_hoac_khong_co_thong_tin": empty,
        "ty_le_truong_rong": {k: round(v / n, 4) for k, v in empty.items()},
        "ty_le_phi_bo_trong": round(sum("Phí: ." in (r.get("cach_thuc_thuc_hien") or "") for r in rows) / n, 4),
        "ty_le_thanh_phan_co_nhanh_dieu_kien": round(
            sum("trường hợp" in (r.get("thanh_phan_ho_so") or "").lower() for r in rows) / n, 4),
        "do_dai_thanh_phan_ho_so_ky_tu": {
            "trung_vi": statistics.median(len(r.get("thanh_phan_ho_so") or "") for r in rows),
            "lon_nhat": max(len(r.get("thanh_phan_ho_so") or "") for r in rows),
        },
        "so_dong_giay_to_uoc_luong_trung_vi": statistics.median(n_items(r.get("thanh_phan_ho_so")) for r in rows),
        "top_co_quan": collections.Counter(r.get("co_quan_thuc_hien") for r in rows).most_common(15),
        "bien_the_dia_phuong_trong_ten": collections.Counter(
            (m.group(1) if (m := VARIANT.search(r.get("ten_thu_tuc") or "")) else None) for r in rows).most_common(15),
        "goi_xin_viec_so_ban_ghi": collections.Counter(g["ma_thu_tuc"] for g in gold),
    }
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    json.dump(stats, open(args.out, "w", encoding="utf-8"), ensure_ascii=False, indent=2, default=str)
    print(json.dumps({k: stats[k] for k in ("so_thu_tuc", "ty_le_phi_bo_trong", "ty_le_thanh_phan_co_nhanh_dieu_kien",
                                            "ty_le_truong_rong")}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
