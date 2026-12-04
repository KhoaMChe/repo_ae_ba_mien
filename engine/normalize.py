"""Chuẩn hóa tiếng Việt: chữ thường, NFC, bỏ dấu câu, gộp khoảng trắng; bản không dấu."""

from __future__ import annotations

import re
import unicodedata

_PUNCT = re.compile(r"[^\w\s]", flags=re.UNICODE)
_SPACES = re.compile(r"\s+")
_VI_DIACRITIC_CHARS = set("ăâđêôơưáàảãạắằẳẵặấầẩẫậéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ")


# Thống nhất kiểu bỏ dấu cũ/mới: "hoá" → "hóa", "thuý" → "thúy".
_TONE_FIX = {
    "oá": "óa", "oà": "òa", "oả": "ỏa", "oã": "õa", "oạ": "ọa",
    "oé": "óe", "oè": "òe", "oẻ": "ỏe", "oẽ": "õe", "oẹ": "ọe",
    "uý": "úy", "uỳ": "ùy", "uỷ": "ủy", "uỹ": "ũy", "uỵ": "ụy",
}
# "qu" là phụ âm đầu nên "quý" giữ nguyên.
_TONE_RE = re.compile("|".join(k if k.startswith("o") else f"(?<!q){k}" for k in _TONE_FIX))


def normalize(text: str) -> str:
    t = unicodedata.normalize("NFC", text).lower()
    t = _TONE_RE.sub(lambda m: _TONE_FIX[m.group(0)], t)
    t = _PUNCT.sub(" ", t)
    return _SPACES.sub(" ", t).strip()


def strip_accents(text: str) -> str:
    t = unicodedata.normalize("NFD", text)
    t = "".join(ch for ch in t if unicodedata.category(ch) != "Mn")
    return unicodedata.normalize("NFC", t).replace("đ", "d").replace("Đ", "D")


def has_diacritics(text: str) -> bool:
    return any(ch in _VI_DIACRITIC_CHARS for ch in text.lower())


def tokens(text: str) -> list[str]:
    return normalize(text).split()


def contains_phrase(haystack_norm: str, phrase_norm: str) -> bool:
    """Cụm từ xuất hiện nguyên vẹn theo ranh giới từ (đã chuẩn hóa cả hai)."""
    if not phrase_norm:
        return False
    return f" {phrase_norm} " in f" {haystack_norm} "


def phrase_match(text: str, phrase: str) -> bool:
    """So khớp cụm từ: có dấu với có dấu; nếu người dùng gõ không dấu thì so bản không dấu."""
    t, p = normalize(text), normalize(phrase)
    if contains_phrase(t, p):
        return True
    if not has_diacritics(t):
        return contains_phrase(strip_accents(t), strip_accents(p))
    return False
