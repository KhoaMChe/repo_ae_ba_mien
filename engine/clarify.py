"""Chọn câu hỏi làm rõ tiếp theo.

Chỉ hỏi câu mà câu trả lời LÀM THAY ĐỔI kết quả: thử mọi lựa chọn, nếu Plan.signature()
giống nhau ở mọi nhánh thì bỏ câu đó. Tối đa manifest.max_questions câu.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from .loader import DataBundle
from .logic import truthy
from .rules import evaluate
from .schema import ClarifyQuestion

UNKNOWN = "unknown"


@dataclass
class NextQuestion:
    question: ClarifyQuestion
    asked_count: int
    estimated_total: int


def _changes_outcome(bundle: DataBundle, purpose_id: str, slots: dict[str, Any], q: ClarifyQuestion) -> bool:
    sigs = set()
    for opt in q.options:
        plan = evaluate(bundle, purpose_id, {**slots, q.slot: opt.value})
        sigs.add(plan.signature())
        if len(sigs) > 1:
            return True
    return False


def candidate_questions(bundle: DataBundle, purpose_id: str, slots: dict[str, Any]) -> list[ClarifyQuestion]:
    purpose = bundle.purposes[purpose_id]
    ctx = {**purpose.default_slots, **slots, "purpose": purpose_id}
    qs = [bundle.questions[qid] for qid in purpose.question_ids]
    out = []
    for q in sorted(qs, key=lambda x: (x.priority, x.id)):
        if ctx.get(q.slot) is not None:
            continue
        if not truthy(q.asked_if, ctx):
            continue
        if _changes_outcome(bundle, purpose_id, slots, q):
            out.append(q)
    return out


def next_question(
    bundle: DataBundle,
    purpose_id: str,
    slots: dict[str, Any],
    asked: list[str] | None = None,
) -> NextQuestion | None:
    asked = list(asked or [])
    limit = bundle.manifest.max_questions
    if len(asked) >= limit:
        return None
    clean = {k: v for k, v in slots.items() if k != "_unknown"}
    cands = [q for q in candidate_questions(bundle, purpose_id, clean) if q.id not in asked]
    if not cands:
        return None
    return NextQuestion(
        question=cands[0],
        asked_count=len(asked),
        estimated_total=min(limit, len(asked) + len(cands)),
    )


def apply_answers(bundle: DataBundle, answers: dict[str, Any]) -> dict[str, Any]:
    """Đổi câu trả lời (theo slot) thành slots; 'unknown' → safe_default + ghi lại để hiện lưu ý."""
    slots: dict[str, Any] = {}
    unknown: list[str] = []
    by_slot = {q.slot: q for q in bundle.questions.values()}
    for slot, value in answers.items():
        if slot == "_unknown":
            continue
        if value == UNKNOWN and slot in by_slot:
            q = by_slot[slot]
            slots[slot] = q.safe_default
            unknown.append(q.id)
        else:
            slots[slot] = value
    if unknown:
        slots["_unknown"] = unknown
    return slots
