"""Tải văn bản gốc chứa biểu mẫu chính thức (để nhóm duyệt chéo data/templates/*.yaml).

Hiện có: Thông tư 101/2026/TT-BCA (Phụ lục biểu mẫu lý lịch tư pháp) – bản PDF quét, ~11 MB,
đăng trên bocongan.gov.vn. Lưu vào data/.cache/mau_chinh_thuc/ (không commit).
Ảnh trang mẫu dùng trong web (web/public/mau/*.png) được xuất từ chính file này, trang 25–28.

Chạy: python research/scripts/download_mau_chinh_thuc.py [--xuat-anh]
"""

from __future__ import annotations

import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data" / ".cache" / "mau_chinh_thuc"
SOURCES = {
    "tt101-2026-bca.pdf": "https://bocongan.gov.vn/media/bca-media/library-20260720152714-8ee277a0-427c-4377-afc8-795cfc0da9ca-thong-tu-101.pdf",
}
# Trang trong TT 101/2026/TT-BCA → ảnh mẫu trong web/public/mau/
PAGES = {25: "lltp-02-2026-trang-1", 26: "lltp-02-2026-trang-2", 27: "lltp-03-2026-trang-1", 28: "lltp-03-2026-trang-2"}


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, url in SOURCES.items():
        dest = OUT / name
        if not dest.exists():
            urllib.request.urlretrieve(url, dest)
        print(f"{dest} ({dest.stat().st_size:,} byte)")
    if "--xuat-anh" in sys.argv:
        import pymupdf  # pip install pymupdf

        doc = pymupdf.open(OUT / "tt101-2026-bca.pdf")
        for n, stem in PAGES.items():
            path = ROOT / "web" / "public" / "mau" / f"{stem}.png"
            doc[n - 1].get_pixmap(dpi=110).save(path)
            print("xuất", path)


if __name__ == "__main__":
    main()
