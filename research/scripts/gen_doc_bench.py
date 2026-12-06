"""Sinh bộ ảnh kiểm thử độ ổn định cho tính năng đối chiếu giấy tờ (web /doi-chieu).

Nguồn ảnh: trang mẫu trong Thông tư 101/2026/TT-BCA (tải bằng download_mau_chinh_thuc.py).
Mỗi ca = 1 ảnh mô phỏng chụp điện thoại + kết quả mong đợi. Seed cố định → tái lập được.
Đầu ra: data/.cache/doc_bench/<id>.jpg và cases.json (không commit – ảnh lớn).

Ghi chú trung thực:
- Đây là ẢNH MÔ PHỎNG (biến đổi ảnh quét), chưa thay được ảnh chụp thật.
- Ca "mẫu cũ" được tạo bằng cách sửa ký hiệu trên mẫu mới thành "…/TT-LLTP" (không có bản gốc mẫu cũ).

Chạy: python research/scripts/gen_doc_bench.py
"""

from __future__ import annotations

import json
import random
from pathlib import Path

import numpy as np
import pymupdf
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parents[2]
PDF = ROOT / "data/.cache/mau_chinh_thuc/tt101-2026-bca.pdf"
import argparse

_ap = argparse.ArgumentParser()
_ap.add_argument("--held-out", action="store_true",
                 help="Bộ giữ lại: seed khác + xáo ngẫu nhiên tham số chụp (không dùng để chỉnh mã)")
_ARGS, _ = _ap.parse_known_args()
OUT = ROOT / ("data/.cache/doc_bench_heldout" if _ARGS.held_out else "data/.cache/doc_bench")
SEED = 2027 if _ARGS.held_out else 42

# Kết quả chấp nhận được, theo nhóm.
ACCEPT = ["khop_mau"]
ACCEPT_OR_RETAKE = ["khop_mau", "doc_thieu", "khong_nhan_ra"]  # ảnh rất kém: được phép yêu cầu chụp lại
RETAKE = ["doc_thieu", "khong_nhan_ra"]
NOT_ACCEPT = ["mau_khac", "mau_cu", "khong_nhan_ra", "doc_thieu"]


def page(doc: pymupdf.Document, n: int, dpi: int = 200) -> Image.Image:
    pix = doc[n - 1].get_pixmap(dpi=dpi)
    return Image.frombytes("RGB", (pix.width, pix.height), pix.samples)


def photo(
    img: Image.Image,
    *,
    angle: float = 0.0,
    blur: float = 0.6,
    light: tuple[float, float] = (1.0, 0.85),
    tint: tuple[float, float, float] = (1.0, 0.98, 0.93),
    margin: float = 0.12,
    scale: float = 0.8,
    jpeg: int = 82,
    glare: float = 0.0,
    shadow: bool = False,
    noise: float = 0.0,
    perspective: float = 0.0,
    crop: tuple[float, float, float, float] | None = None,  # (trái, trên, phải, dưới) tỷ lệ cắt bỏ
    rng: np.random.Generator,
) -> tuple[Image.Image, int]:
    if crop:
        w, h = img.size
        img = img.crop((int(w * crop[0]), int(h * crop[1]), int(w * (1 - crop[2])), int(h * (1 - crop[3]))))
    bg_color = (92, 70, 52)
    bg = Image.new("RGB", (int(img.width * (1 + 2 * margin)), int(img.height * (1 + 2 * margin))), bg_color)
    bg.paste(img, ((bg.width - img.width) // 2, (bg.height - img.height) // 2))
    if perspective:
        w, h = bg.size
        d = perspective * w
        # Hệ số biến đổi phối cảnh: hình thang (cạnh trên hẹp hơn).
        coeffs = _persp_coeffs([(d, 0), (w - d, 0), (w, h), (0, h)], [(0, 0), (w, 0), (w, h), (0, h)])
        bg = bg.transform((w, h), Image.PERSPECTIVE, coeffs, Image.BICUBIC, fillcolor=bg_color)
    if angle:
        bg = bg.rotate(angle, resample=Image.BICUBIC, fillcolor=bg_color)
    a = np.asarray(bg).astype(np.float32)
    grad = np.linspace(light[0], light[1], a.shape[1])[None, :, None]
    a = a * grad * np.array(tint)
    yy, xx = np.mgrid[0 : a.shape[0], 0 : a.shape[1]]
    if glare:
        cy, cx = a.shape[0] * 0.35, a.shape[1] * 0.6
        m = np.exp(-(((yy - cy) / (a.shape[0] * 0.09)) ** 2 + ((xx - cx) / (a.shape[1] * 0.14)) ** 2))
        a = a + m[..., None] * 255 * glare
    if shadow:
        a = a * np.where((xx > a.shape[1] * 0.55) & (yy > a.shape[0] * 0.2), 0.55, 1.0)[..., None]
    if noise:
        a = a + rng.normal(0, noise, a.shape)
    bg = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    if blur:
        bg = bg.filter(ImageFilter.GaussianBlur(blur))
    bg = bg.resize((int(bg.width * scale), int(bg.height * scale)), Image.LANCZOS)
    return bg, jpeg


def _persp_coeffs(src: list[tuple[float, float]], dst: list[tuple[float, float]]) -> list[float]:
    m = []
    for (x, y), (u, v) in zip(dst, src):
        m.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        m.append([0, 0, 0, x, y, 1, -v * x, -v * y])
    b = np.array([c for p in src for c in p], dtype=float)
    return list(np.linalg.solve(np.array(m, dtype=float), b))


def old_form(img: Image.Image) -> Image.Image:
    """Giả lập tờ khai mẫu cũ: thay ký hiệu góc trên bên phải bằng '…/TT-LLTP'."""
    im = img.copy()
    d = ImageDraw.Draw(im)
    w, h = im.size
    box = (int(w * 0.62), int(h * 0.055), int(w * 0.93), int(h * 0.077))
    d.rectangle(box, fill=(255, 255, 255))
    try:
        font = ImageFont.truetype("timesi.ttf", int(h * 0.0105))
    except OSError:
        font = ImageFont.truetype("arial.ttf", int(h * 0.0105))
    d.text((box[0] + 40, box[1] + 4), "Mẫu số 03/2013/TT-LLTP", fill=(30, 30, 30), font=font)
    return im


def main() -> None:
    rng = np.random.default_rng(SEED)
    random.seed(SEED)
    OUT.mkdir(parents=True, exist_ok=True)
    for old in (OUT / "results").glob("*.json"):  # xóa kết quả lần chạy trước
        old.unlink()
    doc = pymupdf.open(PDF)
    p02a, p02b, p03a, p03b = page(doc, 25), page(doc, 26), page(doc, 27), page(doc, 28)
    T02, T03 = "TPL_LLTP_02_2026", "TPL_LLTP_03_2026"
    cases: list[dict] = []

    def jitter(kw: dict) -> dict:
        if not _ARGS.held_out:
            return kw
        k = dict(kw)
        k["angle"] = k.get("angle", 0.0) + float(rng.uniform(-1.5, 1.5))
        k["blur"] = k.get("blur", 0.6) * float(rng.uniform(0.8, 1.2))
        lo, hi = k.get("light", (1.0, 0.85))
        k["light"] = (lo * float(rng.uniform(0.9, 1.05)), hi * float(rng.uniform(0.9, 1.05)))
        k["jpeg"] = int(np.clip(k.get("jpeg", 82) + rng.integers(-15, 10), 25, 95))
        k["scale"] = k.get("scale", 0.8) * float(rng.uniform(0.9, 1.1))
        if k.get("glare"):
            k["glare"] = k["glare"] * float(rng.uniform(0.85, 1.15))
        return k

    def add(cid: str, group: str, desc: str, img: Image.Image, expected_tpl: str, verdicts: list[str],
            quality_fail: list[str] | None = None, **kw) -> None:
        kw = jitter(kw)
        im, q = photo(img, rng=rng, **kw)
        im.save(OUT / f"{cid}.jpg", quality=q)
        cases.append({"id": cid, "group": group, "desc": desc, "file": f"{cid}.jpg", "template": expected_tpl,
                      "accept": verdicts, "quality_fail": quality_fail or [], "params": {k: v for k, v in kw.items()}})

    G1 = "Đúng mẫu – điều kiện chụp thường gặp"
    add("A01", G1, "Mẫu 02 tr.1, chụp thẳng", p02a, T02, ACCEPT, angle=0)
    add("A02", G1, "Mẫu 02 tr.1, nghiêng 2°", p02a, T02, ACCEPT, angle=2)
    add("A03", G1, "Mẫu 02 tr.1, nghiêng -3°", p02a, T02, ACCEPT, angle=-3)
    add("A04", G1, "Mẫu 02 tr.1, nghiêng 5°", p02a, T02, ACCEPT, angle=5)
    add("A05", G1, "Mẫu 02 tr.1, nén JPEG mạnh (q=35)", p02a, T02, ACCEPT, jpeg=35)
    add("A06", G1, "Mẫu 02 tr.1, ánh sáng lệch mạnh (100% → 60%)", p02a, T02, ACCEPT, light=(1.0, 0.6))
    add("A07", G1, "Mẫu 02 tr.1, giấy ngả vàng", p02a, T02, ACCEPT, tint=(1.0, 0.93, 0.78))
    add("A08", G1, "Mẫu 02 tr.1, nhiễu cảm biến nhẹ", p02a, T02, ACCEPT, noise=8)
    add("A09", G1, "Mẫu 02 tr.1, méo phối cảnh nhẹ", p02a, T02, ACCEPT, perspective=0.04)
    add("A10", G1, "Mẫu 02 tr.1, giấy chiếm ~60% khung hình", p02a, T02, ACCEPT, margin=0.35, scale=0.9)
    add("A11", G1, "Mẫu 02 tr.1, mờ nhẹ (σ=1.2)", p02a, T02, ACCEPT, blur=1.2)
    add("A12", G1, "Mẫu 02 tr.1, độ phân giải điện thoại cũ (~1100px)", p02a, T02, ACCEPT, scale=0.55)
    add("A13", G1, "Mẫu 02 tr.2, chụp thẳng", p02b, T02, ACCEPT)
    add("A14", G1, "Mẫu 02 tr.2, nghiêng 3°", p02b, T02, ACCEPT, angle=3)
    add("A15", G1, "Mẫu 03 tr.1, chụp thẳng", p03a, T03, ACCEPT)
    add("A16", G1, "Mẫu 03 tr.1, nghiêng -2°, ánh sáng lệch", p03a, T03, ACCEPT, angle=-2, light=(0.95, 0.7))
    add("A17", G1, "Mẫu 03 tr.2, chụp thẳng", p03b, T03, ACCEPT)
    add("A18", G1, "Mẫu 03 tr.2, nén JPEG q=40", p03b, T03, ACCEPT, jpeg=40)

    G2 = "Đúng mẫu – ảnh kém (được phép yêu cầu chụp lại, không được báo sai mẫu)"
    add("B01", G2, "Mẫu 02 tr.1, bị lóa vùng giữa", p02a, T02, ACCEPT_OR_RETAKE, ["loa_sang"], glare=0.9)
    add("B02", G2, "Mẫu 02 tr.1, bóng tay/điện thoại đổ góc phải", p02a, T02, ACCEPT_OR_RETAKE, shadow=True)
    add("B03", G2, "Mẫu 02 tr.1, tối (chụp trong phòng thiếu sáng)", p02a, T02, ACCEPT_OR_RETAKE, ["do_sang"],
        light=(0.3, 0.22))
    add("B04", G2, "Mẫu 02 tr.1, mờ nặng (σ=3.5)", p02a, T02, ACCEPT_OR_RETAKE, ["do_net"], blur=3.5)
    add("B05", G2, "Mẫu 02 tr.1, độ phân giải rất thấp (~600px)", p02a, T02, ACCEPT_OR_RETAKE, ["kich_thuoc"],
        scale=0.3)
    add("B06", G2, "Mẫu 02 tr.1, nghiêng 10°", p02a, T02, ACCEPT_OR_RETAKE, angle=10)
    add("B07", G2, "Mẫu 02 tr.1, méo phối cảnh mạnh", p02a, T02, ACCEPT_OR_RETAKE, perspective=0.12)
    add("B08", G2, "Mẫu 02 tr.1, nhiễu mạnh", p02a, T02, ACCEPT_OR_RETAKE, noise=30)
    add("B09", G2, "Mẫu 03 tr.1, mờ nặng (σ=3)", p03a, T03, ACCEPT_OR_RETAKE, ["do_net"], blur=3.0)
    add("B10", G2, "Mẫu 03 tr.1, lóa + nghiêng", p03a, T03, ACCEPT_OR_RETAKE, ["loa_sang"], glare=0.9, angle=4)

    G3 = "Ảnh bị cắt – phải yêu cầu chụp lại"
    add("C01", G3, "Mẫu 02 tr.1, mất nửa dưới", p02a, T02, RETAKE, crop=(0, 0, 0, 0.55))
    add("C02", G3, "Mẫu 02 tr.1, mất 2/3 dưới", p02a, T02, RETAKE, crop=(0, 0, 0, 0.68))
    add("C03", G3, "Mẫu 02 tr.1, chỉ còn phần đầu (tiêu đề)", p02a, T02, RETAKE, crop=(0, 0, 0, 0.78))
    add("C04", G3, "Mẫu 03 tr.1, mất nửa dưới", p03a, T03, RETAKE, crop=(0, 0, 0, 0.55))

    G4 = "Sai mẫu – tuyệt đối không được báo Đúng mẫu"
    add("D01", G4, "Cần mẫu 02, chụp mẫu 03 tr.1", p03a, T02, ["mau_khac"])
    add("D02", G4, "Cần mẫu 02, chụp mẫu 03 tr.1 nghiêng 4°", p03a, T02, ["mau_khac"], angle=4)
    add("D03", G4, "Cần mẫu 02, chụp mẫu 03 tr.1 mờ", p03a, T02, ["mau_khac", "doc_thieu", "khong_nhan_ra"], blur=2.0)
    add("D04", G4, "Cần mẫu 03, chụp mẫu 02 tr.1", p02a, T03, ["mau_khac"])
    add("D05", G4, "Cần mẫu 03, chụp mẫu 02 tr.1 nghiêng -3°", p02a, T03, ["mau_khac"], angle=-3)
    add("D06", G4, "Cần mẫu 02, chụp mẫu 03 tr.2", p03b, T02, ["mau_khac"])
    add("D07", G4, "Cần mẫu 03, chụp mẫu 02 tr.2", p02b, T03, ["mau_khac"])

    G5 = "Mẫu cũ hết hiệu lực (giả lập) – phải báo mẫu cũ"
    old = old_form(p02a)
    add("E01", G5, "Tờ khai ký hiệu 03/2013/TT-LLTP, chụp thẳng", old, T02, ["mau_cu"])
    add("E02", G5, "Tờ khai ký hiệu 03/2013/TT-LLTP, nghiêng 3°", old, T02, ["mau_cu"], angle=3)
    add("E03", G5, "Tờ khai ký hiệu 03/2013/TT-LLTP, nén JPEG q=40", old, T02, ["mau_cu"], jpeg=40)

    G6 = "Giấy tờ khác – không được báo Đúng mẫu"
    add("F01", G6, "Trang 1 nội dung Thông tư 101/2026", page(doc, 1), T02, NOT_ACCEPT)
    add("F02", G6, "Danh mục biểu mẫu (Phụ lục)", page(doc, 17), T02, NOT_ACCEPT)
    add("F03", G6, "Phiếu lý lịch tư pháp số 1 (mẫu 06)", page(doc, 31), T02, NOT_ACCEPT)
    add("F04", G6, "Phiếu lý lịch tư pháp số 2 (mẫu 07)", page(doc, 33), T02, NOT_ACCEPT)
    add("F05", G6, "Phiếu tiếp nhận hồ sơ (mẫu 10)", page(doc, 38), T02, NOT_ACCEPT)
    add("F06", G6, "Tờ khai điện tử tương tác (mẫu 04)", page(doc, 29), T02, NOT_ACCEPT)
    add("F07", G6, "Tờ giấy trắng", Image.new("RGB", p02a.size, (250, 250, 248)), T02, NOT_ACCEPT)
    tex = Image.fromarray((rng.random((p02a.height // 8, p02a.width // 8, 3)) * 255).astype(np.uint8)).resize(p02a.size)
    add("F08", G6, "Ảnh không phải giấy tờ (họa tiết ngẫu nhiên)", tex, T02, NOT_ACCEPT)

    (OUT / "cases.json").write_text(json.dumps(cases, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"Đã sinh {len(cases)} ca → {OUT}")


if __name__ == "__main__":
    main()
