"""Văn bản thuần ≤ 1.000 ký tự để gửi Zalo/tin nhắn – tự đọc hiểu, không cần mở app."""

from __future__ import annotations

from .rules import Plan

MAX_LEN = 1000


def _vnd(n: int) -> str:
    return f"{n:,}".replace(",", ".") + "đ"


def share_text(plan: Plan, link: str | None = None) -> str:
    lines = [f"HƯỚNG DẪN CHUẨN BỊ HỒ SƠ: {plan.purpose_name}"]
    if plan.procedures_required:
        lines.append("Thủ tục cần thực hiện:")
        lines += [f"• {p.display_name.split(' (')[0]} (mã {p.official_code or p.code})" for p in plan.procedures_required]
    if plan.procedures_skipped:
        lines.append("Không cần thực hiện:")
        lines += [f"• {p.display_name.split(' (')[0]}" for p in plan.procedures_skipped]
    if plan.procedures_blocked:
        lines.append("Không thực hiện được:")
        lines += [f"• {p.display_name.split(' (')[0]}: {p.reason_vi[:90]}" for p in plan.procedures_blocked]
    if plan.checklist:
        lines.append("Hồ sơ mang theo:")
        lines += [f"☐ {c.name.split(' (')[0]}" for c in plan.checklist]
    fee = plan.fees_estimate
    lines.append(f"Phí, lệ phí dự kiến: {_vnd(fee.total_vnd)}{' (chưa gồm khoản chưa xác định)' if fee.has_unknown else ''}")
    tail = []
    if link:
        tail.append(f"Xem chi tiết: {link}")
    tail.append(plan.disclaimer)
    body = "\n".join(lines)
    footer = "\n" + "\n".join(tail)
    room = MAX_LEN - len(footer)
    if len(body) > room:
        body = body[: room - 1].rsplit("\n", 1)[0] + "\n…"
    return body + footer
