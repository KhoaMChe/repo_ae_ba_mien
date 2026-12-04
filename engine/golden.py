"""Golden test: chạy mọi TestCase trong data/testcases, so expected với Plan.

`python -m engine.golden` in bảng PASS/FAIL + diff. Dùng chung cho pytest và API /eval/run.
"""

from __future__ import annotations

import sys
from dataclasses import asdict, dataclass, field
from typing import Any

from .clarify import apply_answers
from .intent import detect_intent
from .loader import DataBundle, load_bundle
from .rules import Plan, evaluate
from .schema import TestCase


@dataclass
class CaseResult:
    id: str
    description: str
    passed: bool
    diffs: list[str] = field(default_factory=list)
    detected_intent: str | None = None


def missing_sources(plan: Plan) -> list[str]:
    """Mọi item đầu ra phải có source.ref + checked_date."""
    bad = []
    groups: dict[str, list[Any]] = {
        "procedure": plan.procedures_required + plan.procedures_skipped + plan.procedures_blocked,
        "checklist": plan.checklist,
        "step": plan.counter_steps,
        "fee": plan.fees_estimate.items,
        "note": plan.notes,
        "prep": plan.prep_items,
        "doc_skip": plan.docs_not_required,
    }
    for name, items in groups.items():
        for it in items:
            src = getattr(it, "source", None)
            if src is None or not src.ref or src.checked_date is None:
                bad.append(f"{name}:{getattr(it, 'code', None) or getattr(it, 'doc_id', None) or getattr(it, 'id', '?')}")
    return bad


def run_case(bundle: DataBundle, tc: TestCase) -> CaseResult:
    res = CaseResult(id=tc.id, description=tc.description, passed=True)
    slots: dict[str, Any] = {}
    exp = tc.expected
    if tc.input_text:
        det = detect_intent(bundle, tc.input_text, use_llm=False)
        res.detected_intent = det["intent_id"]
        want = exp.intent_id or tc.purpose_id
        if det["intent_id"] != want:
            res.diffs.append(f"intent: mong đợi {want}, nhận {det['intent_id']}")
        slots.update(det["slots"])
    slots.update(apply_answers(bundle, tc.slots))
    plan = evaluate(bundle, tc.purpose_id, slots)

    def cmp_set(label: str, want: list[str], got: list[str]) -> None:
        if set(want) != set(got):
            res.diffs.append(f"{label}: thiếu {sorted(set(want) - set(got))}, thừa {sorted(set(got) - set(want))}")

    cmp_set("procedures_required", exp.procedures_required, [p.code for p in plan.procedures_required])
    cmp_set("procedures_skipped", exp.procedures_skipped, [p.code for p in plan.procedures_skipped])
    cmp_set("procedures_blocked", exp.procedures_blocked, [p.code for p in plan.procedures_blocked])
    got_docs = {c.doc_id for c in plan.checklist}
    if miss := sorted(set(exp.docs_required) - got_docs):
        res.diffs.append(f"docs_required: thiếu {miss}")
    if extra := sorted(set(exp.docs_not_required) & got_docs):
        res.diffs.append(f"docs_not_required: vẫn yêu cầu {extra}")
    if exp.fee_vnd is not None and exp.fee_vnd != plan.fees_estimate.total_vnd:
        res.diffs.append(f"fee_vnd: mong đợi {exp.fee_vnd}, nhận {plan.fees_estimate.total_vnd}")
    note_ids = {n.id for n in plan.notes}
    if miss := sorted(set(exp.notes_include) - note_ids):
        res.diffs.append(f"notes_include: thiếu {miss}")
    if bad := missing_sources(plan):
        res.diffs.append(f"thiếu nguồn: {bad}")
    res.passed = not res.diffs
    return res


def run_all(bundle: DataBundle | None = None) -> dict[str, Any]:
    bundle = bundle or load_bundle()
    results = [run_case(bundle, tc) for tc in bundle.testcases]
    passed = sum(r.passed for r in results)
    return {
        "data_version": bundle.data_version,
        "total": len(results),
        "passed": passed,
        "failed": len(results) - passed,
        "results": [asdict(r) for r in results],
    }


def main() -> int:
    out = run_all()
    for r in out["results"]:
        mark = "PASS" if r["passed"] else "FAIL"
        print(f"{mark}  {r['id']:<5} {r['description'][:70]}")
        for d in r["diffs"]:
            print(f"        - {d}")
    print(f"\n{out['passed']}/{out['total']} PASS  (data {out['data_version']})")
    return 0 if out["failed"] == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
