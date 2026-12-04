"""Bộ hiểu câu hỏi bằng LLM – TÙY CHỌN, mặc định tắt.

Bật bằng biến môi trường LLM_PROVIDER=anthropic (cần `pip install anthropic` và
ANTHROPIC_API_KEY). Model: LLM_MODEL (mặc định claude-opus-5-5).

LLM CHỈ trả JSON {intent_id, slots} theo schema cố định. Kết quả được kiểm tra lại:
intent_id phải thuộc danh sách cho trước, slot/giá trị phải thuộc tập cho phép. Sai → None,
và engine dùng bộ phân loại không-LLM. LLM không bao giờ sinh giấy tờ, phí, căn cứ pháp lý.
"""

from __future__ import annotations

import json
import os
from typing import Any

from .loader import DataBundle

DEFAULT_MODEL = "claude-opus-5-5"


def enabled() -> bool:
    return os.getenv("LLM_PROVIDER", "").lower() == "anthropic" and os.getenv("DEMO_OFFLINE") != "1"


def allowed_slot_values(bundle: DataBundle) -> dict[str, list[str]]:
    values: dict[str, set[str]] = {}
    for q in bundle.questions.values():
        values.setdefault(q.slot, set()).update(o.value for o in q.options)
    for sp in bundle.lexicon.slot_patterns:
        values.setdefault(sp.slot, set()).add(str(sp.value))
    for hints in bundle.lexicon.procedure_slot_hints.values():
        for k, v in hints.items():
            values.setdefault(k, set()).add(str(v))
    for p in bundle.purposes.values():
        for k, v in p.default_slots.items():
            values.setdefault(k, set()).add(str(v))
    return {k: sorted(v) for k, v in values.items()}


def _schema(bundle: DataBundle) -> dict[str, Any]:
    slot_props = {
        slot: {"type": "string", "enum": vals} for slot, vals in allowed_slot_values(bundle).items()
    }
    return {
        "type": "object",
        "properties": {
            "intent_id": {"type": "string", "enum": [*bundle.purposes.keys(), "none"]},
            "slots": {"type": "object", "properties": slot_props, "additionalProperties": False},
        },
        "required": ["intent_id", "slots"],
        "additionalProperties": False,
    }


def validate_output(bundle: DataBundle, data: Any) -> dict[str, Any] | None:
    if not isinstance(data, dict):
        return None
    intent = data.get("intent_id")
    if intent not in bundle.purposes:
        return None
    allowed = allowed_slot_values(bundle)
    slots_in = data.get("slots") or {}
    if not isinstance(slots_in, dict):
        return None
    slots = {k: v for k, v in slots_in.items() if k in allowed and str(v) in allowed[k]}
    return {"intent_id": intent, "slots": slots}


def parse(bundle: DataBundle, text: str) -> dict[str, Any] | None:
    """Gọi LLM; trả {intent_id, slots} đã validate hoặc None (lỗi/tắt/từ chối)."""
    if not enabled():
        return None
    try:
        import anthropic  # type: ignore[import-not-found]
    except ImportError:
        return None
    purposes = "\n".join(f"- {p.id}: {p.name} – {p.description}" for p in bundle.purposes.values())
    system = (
        "Bạn phân loại câu nói tiếng Việt của người dân về giấy tờ hành chính. "
        "Chỉ chọn intent_id trong danh sách, hoặc 'none' nếu không khớp. "
        "Chỉ điền slot khi câu nói nêu rõ; không suy đoán. Không thêm thông tin nào khác.\n"
        f"Danh sách mục đích:\n{purposes}"
    )
    try:
        client = anthropic.Anthropic()
        response = client.messages.create(
            model=os.getenv("LLM_MODEL", DEFAULT_MODEL),
            max_tokens=1024,
            system=system,
            messages=[{"role": "user", "content": text}],
            output_config={"effort": "low", "format": {"type": "json_schema", "schema": _schema(bundle)}},
        )
    except anthropic.APIConnectionError:
        return None
    except anthropic.APIStatusError:
        return None
    if response.stop_reason == "refusal":
        return None
    raw = next((b.text for b in response.content if b.type == "text"), "")
    try:
        return validate_output(bundle, json.loads(raw))
    except json.JSONDecodeError:
        return None
