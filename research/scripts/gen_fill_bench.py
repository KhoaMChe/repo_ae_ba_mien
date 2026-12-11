"""Sinh bộ ảnh tờ khai ĐÃ ĐIỀN (đúng và có lỗi cài sẵn) để kiểm thử tính năng kiểm tra nội dung điền.

Cách làm: lấy đúng trang mẫu chính thức (TT 101/2026/TT-BCA – bản quét; TT 25/2026/TT-BYT – PDF có chữ),
điền chữ đánh máy vào sau từng nhãn in sẵn (nền trắng như khi điền bằng máy tính), xuất PNG.
Vị trí nhãn: bản quét lấy từ tesseract.js (`web/scripts/ocr_boxes.mjs`), PDF có chữ lấy bằng pymupdf.

Mọi họ tên, số giấy tờ là GIẢ (không phải dữ liệu cá nhân thật).
Chạy:  python research/scripts/gen_fill_bench.py   → data/.cache/fill_bench/{*.png, cases.json}
Cần:   pymupdf; Node + web/node_modules (tesseract.js) cho lần chạy đầu (vị trí nhãn được lưu đệm).
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "data" / ".cache"
OUT = CACHE / "fill_bench"
SRC = OUT / "src"
FONT = "C:/Windows/Fonts/times.ttf" if sys.platform == "win32" else "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
HAND = "C:/Windows/Fonts/segoesc.ttf"  # kiểu chữ giống viết tay – chỉ để đo giới hạn
DPI = 200

LLTP_PAGES = {"lltp02-1": 25, "lltp02-2": 26, "lltp03-1": 27, "lltp03-2": 28}
GKSK_PAGES = {f"gksk-{i}": 8 + i for i in range(1, 6)}


def fold(s: str) -> str:
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if not unicodedata.combining(c)).replace("đ", "d").replace("Đ", "D").lower()
    return "".join(c if c.isalnum() else " " for c in s)


def toks(s: str) -> list[str]:
    return fold(s).split()


# ------------------------------------------------------------ bản quét LLTP ----

def ensure_boxes() -> dict[str, list[dict]]:
    path = SRC / "boxes.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    SRC.mkdir(parents=True, exist_ok=True)
    doc = pymupdf.open(CACHE / "mau_chinh_thuc" / "tt101-2026-bca.pdf")
    files = []
    for stem, n in LLTP_PAGES.items():
        f = SRC / f"{stem}.png"
        if not f.exists():
            doc[n - 1].get_pixmap(dpi=DPI).save(f)
        files.append(str(f))
    res = subprocess.run(["node", "scripts/ocr_boxes.mjs", *files], cwd=ROOT / "web", capture_output=True,
                         text=True, encoding="utf-8", check=True, shell=sys.platform == "win32")
    raw = json.loads(res.stdout)
    boxes = {Path(k).stem: v for k, v in raw.items()}
    path.write_text(json.dumps(boxes, ensure_ascii=False), encoding="utf-8")
    return boxes


# Nhãn mà tesseract đọc sót/sai trên bản quét (dòng chấm dẫn gây nhiễu): vị trí đo tay trên ảnh 200 dpi,
# (x cuối nhãn, y chân chữ). Khóa: (nhãn, số mục) → danh sách theo thứ tự xuất hiện.
OVERRIDES: dict[str, dict[tuple[str, int | None], list[tuple[int, int]]]] = {
    "lltp02-1": {
        ("Kính gửi", None): [(610, 598)], ("Họ và tên", 1): [(417, 672)], ("Dân tộc", 7): [(998, 885)],
        ("Nơi tạm trú", 9): [(450, 1008)], ("CCCD/ CC/ Chứng nhận căn cước/ Hộ chiếu", 11): [(937, 1108)],
        ("Số", None): [(288, 1168)], ("Nơi cấp", None): [(1042, 1220)], ("mail", None): [(1012, 1435)],
    },
    "lltp03-1": {
        ("Kính gửi", None): [(513, 627)], ("Họ và tên", 1): [(413, 763)],
        ("CCCD/ CC/ Chứng nhận căn cước/ Hộ chiếu", 3): [(910, 872)], ("Số", None): [(277, 942), (290, 1915)],
        ("Nơi cấp", None): [(942, 995), (988, 1967)], ("mail", None): [(925, 1110)], ("Họ và tên", 8): [(420, 1388)],
        ("Dân tộc", 14): [(1135, 1612)], ("CCCD/ CC/ Chứng nhận căn cước/ Hộ chiếu", 18): [(942, 1850)],
        ("Họ tên cha", 19): [(463, 2030)], ("Họ tên mẹ", 20): [(463, 2088)],
    },
    "lltp03-2": {("Họ tên vợ/chồng", 21): [(532, 180)]},
}


class ScanPage:
    """Trang bản quét: tìm nhãn trong danh sách từ OCR, điền chữ ngay sau nhãn."""

    def __init__(self, stem: str, words: list[dict]):
        self.img = SRC / f"{stem}.png"
        # Lần chạy chế độ phân đoạn 6 (khối văn bản đồng nhất) đọc được nhiều dòng nhất.
        lines = words[1]
        self.flat: list[tuple[str, dict]] = [
            (t, {**w, "line": n}) for n, ln in enumerate(lines) for w in ln["words"] for t in toks(w["text"])
        ]
        self.over = {k: list(v) for k, v in OVERRIDES.get(stem, {}).items()}
        self.cursor = 0
        self.writes: list[tuple[float, float, str, float]] = []

    def find(self, anchor: str, item: int | None = None, same_line_as: dict | None = None) -> dict:
        manual = self.over.get((anchor, item))
        if manual:
            x, y = manual.pop(0)
            return {"x0": x - 40, "x1": x, "y0": y - 26, "y1": y, "line": -1 - len(manual) - 100 * y}
        a = toks(anchor)
        for i in range(self.cursor, len(self.flat) - len(a) + 1):
            if all(self.flat[i + k][0] == a[k] for k in range(len(a))):
                if item is not None and (i == 0 or self.flat[i - 1][0] != str(item)):
                    continue
                if same_line_as is not None and abs(self.flat[i][1]["y1"] - same_line_as["y1"]) > 30:
                    continue
                self.cursor = i + len(a)
                return self.flat[i + len(a) - 1][1]
        raise LookupError(f"{self.img.name}: không thấy nhãn '{anchor}' (mục {item})")

    def put(self, w: dict, text: str) -> None:
        # OCR hay gộp dòng chấm dẫn vào từ cuối nhãn ("sinh:........") → cắt bbox theo tỷ lệ ký tự không phải chấm.
        raw = w.get("text", "")
        core = re.split(r"[.…]{2,}", raw)[0]
        x1 = w["x1"]
        if raw and len(core) < len(raw):
            x1 = w["x0"] + (w["x1"] - w["x0"]) * (len(core) + 1) / len(raw)
        self.writes.append((x1 + 14, w["y1"], text, 30.0))

    def render(self, dest: Path, font: str = FONT) -> None:
        pix = pymupdf.Pixmap(str(self.img))
        doc = pymupdf.open()
        page = doc.new_page(width=pix.width, height=pix.height)
        page.insert_image(page.rect, filename=str(self.img))
        for x, y, text, size in self.writes:
            width = pymupdf.Font(fontfile=font).text_length(text, fontsize=size)
            page.draw_rect(pymupdf.Rect(x - 4, y - size * 0.95, x + width + 6, y + size * 0.3), color=None, fill=(1, 1, 1))
            page.insert_text((x, y), text, fontsize=size, fontfile=font, fontname="F0", color=(0.05, 0.05, 0.25))
        page.get_pixmap(dpi=72).save(dest)


def fill_scan(stem: str, boxes: dict, values: list[tuple], dest: Path, font: str = FONT) -> None:
    """values: (anchor, item, text) hoặc ("@line", [(anchor, text), ...]) cho dòng nhiều chỗ điền."""
    sp = ScanPage(stem, boxes[stem])
    for v in values:
        if v[0] == "@line":
            first = None
            for anchor, text in v[1]:
                w = sp.find(anchor, None, first)
                first = first or w
                if text:
                    sp.put(w, text)
            continue
        anchor, item, text = v
        w = sp.find(anchor, item)
        if text:
            sp.put(w, text)
    sp.render(dest, font)


# ------------------------------------------------------------------ GKSK ----

def fill_pdf(page_no: int, values: list[tuple[str, str]], dest: Path, font: str = FONT) -> None:
    doc = pymupdf.open(CACHE / "mau_chinh_thuc" / "tt25-2026-byt-kem.pdf")
    doc.select([page_no - 1])
    page = doc[0]
    for needle, text in values:
        hits = page.search_for(needle)
        if not hits:
            raise LookupError(f"GKSK trang {page_no}: không thấy '{needle}'")
        # Một cụm tìm được có thể gồm nhiều hình chữ nhật (khác kiểu chữ) – lấy mép phải xa nhất trên cùng dòng.
        first = hits[0]
        right = max((h for h in hits if abs(h.y1 - first.y1) < 3 and h.x0 >= first.x0 - 1), key=lambda h: h.x1)
        r = pymupdf.Rect(first.x0, first.y0, right.x1, first.y1)
        x, y, size = r.x1 + 3, r.y1 - 2.5, 11.5
        width = pymupdf.Font(fontfile=font).text_length(text, fontsize=size)
        page.draw_rect(pymupdf.Rect(x - 1, r.y0, x + width + 3, r.y1 + 1), color=None, fill=(1, 1, 1))
        page.insert_text((x, y), text, fontsize=size, fontfile=font, fontname="F0", color=(0.05, 0.05, 0.25))
    page.get_pixmap(dpi=DPI).save(dest)


# ------------------------------------------------------------- dữ liệu giả ----

P02_GOOD = [
    ("Kính gửi", None, "Công an tỉnh Đồng Nai"),
    ("Họ và tên", 1, "NGUYỄN VĂN AN"),
    ("Tên gọi khác (nếu có)", 2, ""),
    ("Giới tính", 3, "Nam"),
    ("Ngày, tháng, năm sinh", 4, "15/08/1995"),
    ("Nơi đăng ký khai sinh", 5, "UBND xã Tân Hạnh, tỉnh Đồng Nai"),
    ("Quốc tịch", 6, "Việt Nam"),
    ("Dân tộc", 7, "Kinh"),
    ("Nơi thường trú", 8, "Số 12 đường Lê Lợi, phường Trấn Biên, tỉnh Đồng Nai"),
    ("Nơi tạm trú", 9, "//"),
    ("Nơi ở hiện nay", 10, "Số 12 đường Lê Lợi, phường Trấn Biên, tỉnh Đồng Nai"),
    ("CCCD/ CC/ Chứng nhận căn cước/ Hộ chiếu", 11, "Căn cước"),
    ("@line", [("Số", "075095001234")]),
    ("@line", [("Cấp ngày", "12"), ("tháng", "05"), ("năm", "2024"), ("Nơi cấp", "Bộ Công an")]),
    ("Họ tên cha", 12, "Nguyễn Văn Bình"),
    ("Họ tên mẹ", 13, "Trần Thị Cúc"),
    ("Họ tên vợ/chồng", 14, "//"),
    ("@line", [("Số điện thoại", "0912345678"), ("mail", "an.nguyen@example.com")]),
]
P02_GOOD_P2 = [("Số lượng Phiếu lý lịch tư pháp yêu cầu cấp", 19, "01")]


def replace(values: list[tuple], anchor: str, text: str) -> list[tuple]:
    out = []
    for v in values:
        if v[0] == anchor:
            out.append((v[0], v[1], text))
        elif v[0] == "@line" and any(a == anchor for a, _ in v[1]):
            out.append(("@line", [(a, text if a == anchor else t) for a, t in v[1]]))
        else:
            out.append(v)
    return out


def blank(values: list[tuple]) -> list[tuple]:
    return [(v[0], [(a, "") for a, _ in v[1]]) if v[0] == "@line" else (v[0], v[1], "") for v in values]


def p03_values(good: bool) -> tuple[list[tuple], list[tuple]]:
    p1 = [
        ("Kính gửi", None, "Công an tỉnh Đồng Nai"),
        ("Họ và tên", 1, "TRẦN THỊ CÚC"),
        ("Ngày, tháng, năm sinh", 2, "03/02/1970"),
        ("CCCD/ CC/ Chứng nhận căn cước/ Hộ chiếu", 3, "Căn cước công dân"),
        ("@line", [("Số", "075170004321")]),
        ("@line", [("Cấp ngày", "20"), ("tháng", "06"), ("năm", "2021"), ("Nơi cấp", "Cục Cảnh sát QLHC về TTXH")]),
        ("Địa chỉ liên hệ", 4, "Số 12 đường Lê Lợi, phường Trấn Biên, tỉnh Đồng Nai"),
        ("@line", [("Số điện thoại", "0987654321"), ("mail", "")]),
        ("Mối quan hệ với người được cấp Phiếu lý lịch tư pháp", 6, "Mẹ"),
        ("Họ và tên", 8, "NGUYỄN VĂN AN" if good else "Nguyễn Văn An"),
        ("Tên gọi khác (nếu có)", 9, ""),
        ("Giới tính", 10, "Nam"),
        ("Ngày, tháng, năm sinh", 11, "15/08/1995"),
        ("Nơi đăng ký khai sinh", 12, "UBND xã Tân Hạnh, tỉnh Đồng Nai"),
        ("Quốc tịch", 13, "Việt Nam"),
        ("Dân tộc", 14, "Kinh"),
        ("Nơi thường trú", 15, "Số 12 đường Lê Lợi, phường Trấn Biên, tỉnh Đồng Nai"),
        ("Nơi tạm trú", 16, "//"),
        ("Nơi ở hiện nay", 17, "Số 12 đường Lê Lợi, phường Trấn Biên, tỉnh Đồng Nai"),
        ("CCCD/ CC/ Chứng nhận căn cước/ Hộ chiếu", 18, "Căn cước"),
        ("@line", [("Số", "075095001234")]),
        ("@line", [("Cấp ngày", "12"), ("tháng", "05"), ("năm", "2024"), ("Nơi cấp", "Bộ Công an")]),
        ("Họ tên cha", 19, "Nguyễn Văn Bình"),
        ("Họ tên mẹ", 20, "Trần Thị Cúc"),
    ]
    p2 = [("Họ tên vợ/chồng", 21, "//" if good else ""),
          ("Số lượng Phiếu lý lịch tư pháp yêu cầu cấp", 25, "01" if good else "")]
    return p1, p2


GKSK_P1 = [
    ("(viết chữ in hoa):", "NGUYỄN VĂN AN"),
    ("3. Ngày tháng năm sinh:", "15/08/1995"),
    ("(Tuổi:", "31"),
    ("4. Số CCCD/Hộ chiếu/Mã định danh:", "075095001234"),
    ("5. Cấp ngày", "12/05/2024"),
    ("Nơi cấp", "Bộ Công an"),
    ("6. Dân tộc:", "Kinh"),
    ("10. Nơi ở hiện tại: Tỉnh/ thành:", "Đồng Nai"),
    ("phường/ xã:", "Trấn Biên"),
    ("số nhà/ thôn/ xóm", "Số 12 Lê Lợi"),
    ("11. Nghề nghiệp:", "Kế toán"),
    ("12. Nơi làm việc, học tập:", "Công ty TNHH Minh Phát"),
    ("13. Lý do khám sức khỏe:", "Đi làm"),
]
GKSK_P5 = [
    ("1. Tình trạng sức khỏe; mắc các bệnh, tật (nếu có)", "Bình thường"),
    ("2. Phân loại sức khỏe (theo quy định của Bộ Y tế)", "Loại I"),
]


def gksk_replace(values: list[tuple[str, str]], needle: str, text: str) -> list[tuple[str, str]]:
    return [(n, text if n == needle else t) for n, t in values]


# ------------------------------------------------------------------ ca thử ----

def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    boxes = ensure_boxes()
    cases: list[dict] = []

    def scan(name: str, stem: str, values: list[tuple], font: str = FONT) -> str:
        fill_scan(stem, boxes, values, OUT / name, font)
        return name

    def gk(name: str, page: int, values: list[tuple[str, str]]) -> str:
        fill_pdf(8 + page, values, OUT / name)
        return name

    def case(cid: str, desc: str, tpl: str, files: list[str], verdict: list[str], expect: dict[str, list[str]],
             missing: str = "", problems: str = "") -> None:
        cases.append({"id": cid, "desc": desc, "template": tpl, "files": files, "verdict": verdict,
                      "expect": expect, "missing": missing, "problems": problems})

    T02, T03, TG = "TPL_LLTP_02_2026", "TPL_LLTP_03_2026", "TPL_GKSK_03_2026"

    # ---- Mẫu 02/2026/LLTP
    good1 = scan("f02_dung_t1.png", "lltp02-1", P02_GOOD)
    good2 = scan("f02_dung_t2.png", "lltp02-2", P02_GOOD_P2)
    ok_all = {k: ["dat"] for k in ["kinh_gui", "ho_ten", "gioi_tinh", "ngay_sinh", "noi_dk_ks", "quoc_tich", "dan_toc",
                                   "thuong_tru", "noi_o", "loai_giay_to", "so_giay_to", "ngay_cap", "noi_cap", "cha",
                                   "me", "vo_chong", "dien_thoai", "so_luong"]}
    case("F01", "Mẫu 02 điền đúng, đủ 2 trang", T02, [good1, good2], ["khop_mau"], ok_all, missing="", problems="0")
    case("F02", "Mẫu 02 điền đúng, chụp trang 2 trước", T02, [good2, good1], ["khop_mau"], ok_all, problems="0")
    e1 = scan("f02_trong_t1.png", "lltp02-1", blank(P02_GOOD))
    e2 = scan("f02_trong_t2.png", "lltp02-2", blank(P02_GOOD_P2))
    case("F03", "Mẫu 02 chưa điền gì", T02, [e1, e2], ["khop_mau"],
         {k: ["thieu"] for k in ["kinh_gui", "ho_ten", "gioi_tinh", "ngay_sinh", "noi_dk_ks", "quoc_tich", "dan_toc",
                                 "thuong_tru", "loai_giay_to", "so_giay_to", "ngay_cap", "noi_cap", "cha", "me",
                                 "vo_chong", "so_luong"]})
    v = P02_GOOD
    v = replace(v, "Họ và tên", "Nguyễn Văn An")
    v = replace(v, "Ngày, tháng, năm sinh", "1995")
    v = replace(v, "CCCD/ CC/ Chứng nhận căn cước/ Hộ chiếu", "")
    v = replace(v, "Số", "271234567")
    v = replace(v, "Họ tên cha", "")
    v = replace(v, "Số điện thoại", "091234567")
    case("F04", "Mẫu 02 – lỗi hay gặp: chữ thường, thiếu ngày sinh, bỏ trống loại giấy tờ, số CMND 9 số, "
         "bỏ trống họ tên cha, điện thoại thiếu số", T02, [scan("f02_loi_t1.png", "lltp02-1", v), good2], ["khop_mau"],
         {"ho_ten": ["sai_dinh_dang"], "ngay_sinh": ["sai_dinh_dang"], "loai_giay_to": ["thieu"],
          "so_giay_to": ["luu_y"], "cha": ["thieu"], "dien_thoai": ["sai_dinh_dang"], "me": ["dat"]})
    v = replace(P02_GOOD, "Nơi đăng ký khai sinh", "15/08/1995")
    v = replace(v, "Họ tên cha", "0912345678")
    v = replace(v, "Giới tính", "Kinh")
    case("F05", "Mẫu 02 – điền nhầm ô (ngày sinh vào ô nơi khai sinh, số điện thoại vào ô họ tên cha, "
         "dân tộc vào ô giới tính)", T02, [scan("f02_nham_t1.png", "lltp02-1", v), good2], ["khop_mau"],
         {"noi_dk_ks": ["nham_o"], "cha": ["nham_o"], "gioi_tinh": ["nham_o"], "ho_ten": ["dat"]})
    case("F06", "Mẫu 02 – chỉ chụp trang 1", T02, [good1], ["khop_mau"],
         {"so_luong": ["chua_chup"], "ho_ten": ["dat"]}, missing="2")
    v = replace(P02_GOOD, "Nơi thường trú", "")
    v = replace(v, "Nơi tạm trú", "")
    v = replace(v, "Nơi ở hiện nay", "")
    case("F07", "Mẫu 02 – bỏ trống cả nơi thường trú, tạm trú, nơi ở hiện nay", T02,
         [scan("f02_noio_t1.png", "lltp02-1", v), good2], ["khop_mau"], {"thuong_tru": ["thieu"]})
    v = replace(P02_GOOD, "Ngày, tháng, năm sinh", "31/02/1995")
    case("F08", "Mẫu 02 – ngày sinh không có thật (31/02)", T02, [scan("f02_ngay_t1.png", "lltp02-1", v), good2],
         ["khop_mau"], {"ngay_sinh": ["sai_dinh_dang"]})

    # ---- Mẫu 03/2026/LLTP
    p1, p2 = p03_values(True)
    g31, g32 = scan("f03_dung_t1.png", "lltp03-1", p1), scan("f03_dung_t2.png", "lltp03-2", p2)
    case("F09", "Mẫu 03 điền đúng, đủ 2 trang", T03, [g31, g32], ["khop_mau"],
         {k: ["dat"] for k in ["yc_ho_ten", "yc_ngay_sinh", "yc_so_giay_to", "yc_dia_chi", "ho_ten", "ngay_sinh",
                               "so_giay_to", "cha", "me", "vo_chong", "so_luong"]}, problems="0")
    p1, p2 = p03_values(False)
    case("F10", "Mẫu 03 – mục 8 chữ thường, bỏ trống mục 21 và số lượng phiếu", T03,
         [scan("f03_loi_t1.png", "lltp03-1", p1), scan("f03_loi_t2.png", "lltp03-2", p2)], ["khop_mau"],
         {"ho_ten": ["sai_dinh_dang"], "vo_chong": ["thieu"], "so_luong": ["thieu"], "yc_ho_ten": ["dat"]})
    case("F11", "Cần Mẫu 02 nhưng nộp Mẫu 03 đã điền", T02, [g31, g32], ["mau_khac"], {})

    # ---- Giấy khám sức khỏe Mẫu 03
    gk1 = gk("gksk_dung_t1.png", 1, GKSK_P1)
    gk2 = gk("gksk_dung_t2.png", 2, [])
    gk5 = gk("gksk_dung_t5.png", 5, GKSK_P5)
    gk_ok = {k: ["dat"] for k in ["ho_ten", "ngay_sinh", "so_giay_to", "ngay_cap", "noi_cap", "dan_toc", "noi_o",
                                  "nghe_nghiep", "ly_do", "tinh_trang", "phan_loai"]}
    case("F12", "Giấy khám sức khỏe điền đúng (trang 1, 2, 5)", TG, [gk1, gk2, gk5], ["khop_mau"], gk_ok, problems="0")
    case("F13", "Giấy khám sức khỏe đủ 5 trang", TG,
         [gk1, gk2, gk("gksk_dung_t3.png", 3, []), gk("gksk_dung_t4.png", 4, []), gk5], ["khop_mau"], gk_ok,
         problems="0")
    v = gksk_replace(GKSK_P1, "3. Ngày tháng năm sinh:", "20/03/2010")
    v = gksk_replace(v, "(Tuổi:", "16")
    case("F14", "Giấy khám sức khỏe – người chưa đủ 18 tuổi dùng Mẫu 03", TG, [gk("gksk_tuoi_t1.png", 1, v), gk2, gk5],
         ["khop_mau"], {"ngay_sinh": ["sai_dinh_dang"]})
    case("F15", "Giấy khám sức khỏe – cơ sở chưa ghi kết luận", TG, [gk1, gk2, gk("gksk_trong_t5.png", 5, [])],
         ["khop_mau"], {"tinh_trang": ["thieu"], "phan_loai": ["thieu"]})
    case("F16", "Giấy khám sức khỏe – thiếu trang kết luận", TG, [gk1, gk2], ["khop_mau"],
         {"tinh_trang": ["chua_chup"]}, missing="5")
    v = gksk_replace(GKSK_P1, "(viết chữ in hoa):", "")
    v = gksk_replace(v, "13. Lý do khám sức khỏe:", "")
    v = gksk_replace(v, "4. Số CCCD/Hộ chiếu/Mã định danh:", "07509500")
    case("F17", "Giấy khám sức khỏe – bỏ trống họ tên, lý do khám; số định danh thiếu chữ số", TG,
         [gk("gksk_loi_t1.png", 1, v), gk2, gk5], ["khop_mau"],
         {"ho_ten": ["thieu"], "ly_do": ["thieu"], "so_giay_to": ["sai_dinh_dang"]})
    case("F18", "Cần giấy khám sức khỏe nhưng chụp tờ khai lý lịch tư pháp", TG, [good1, good2],
         ["khong_nhan_ra", "mau_khac"], {})

    # ---- Giới hạn: chữ kiểu viết tay (không tính đạt/không đạt, chỉ đo)
    if Path(HAND).exists():
        case("H01", "Mẫu 02 điền bằng kiểu chữ giống viết tay (đo giới hạn, không chấm)", T02,
             [scan("f02_viettay_t1.png", "lltp02-1", P02_GOOD, HAND), good2], ["khop_mau", "doc_thieu", "khong_nhan_ra"],
             {})

    # Ô toàn chữ số (điện thoại, ngày cấp, số giấy tờ, số lượng): OCR hay đọc nhầm "0" thành "g"/"o" với phông
    # Times. Khi đó hệ thống phải báo "chưa đọc rõ, kiểm tra lại" (luu_y) – chấp nhận được; KHÔNG được báo
    # "đạt" cho ô sai, cũng không được báo "sai" cho ô đúng.
    # Ô cho phép ghi “//”: OCR hay đọc “//” thành "L=", "l/" → "nên xem lại" là chấp nhận được với ô đúng.
    for c in cases:
        for k, ok in c["expect"].items():
            if k in {"cha", "me", "vo_chong"} and ok == ["dat"]:
                ok.append("luu_y")
    digit = {"dien_thoai", "yc_dien_thoai", "ngay_cap", "yc_ngay_cap", "so_giay_to", "yc_so_giay_to", "so_luong"}
    for c in cases:
        for k, ok in c["expect"].items():
            if k in digit and ("dat" in ok or "sai_dinh_dang" in ok) and "luu_y" not in ok:
                ok.append("luu_y")
        if c["problems"] == "0":
            c["problems"] = ""  # số mục cần sửa kiểm qua từng ô ở trên

    (OUT / "cases.json").write_text(json.dumps(cases, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(cases)} ca, {len(list(OUT.glob('*.png')))} ảnh → {OUT}")


if __name__ == "__main__":
    main()
