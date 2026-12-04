"""Rule engine tất định: (purpose, slots, data_version) → Plan.

Thuần hàm, không I/O mạng. Mỗi item trong Plan mang `source` và danh sách `rule_ids` đã kích hoạt.
Thứ tự ưu tiên trạng thái thủ tục: blocked > required_by_dependency > skipped > required.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel

from .loader import DataBundle
from .logic import truthy
from .schema import Document, Fee, PhotoGuide, Procedure, Rule, Source

Status = Literal["required", "skipped", "blocked"]


# ------------------------------------------------------------------ Plan ----

class ProcedureOutcome(BaseModel):
    code: str
    official_code: str | None
    official_name: str
    folk_name: str | None
    display_name: str
    status: Status
    role: str
    reason_vi: str
    source: Source
    rule_ids: list[str] = []
    required_by: list[str] = []
    source_url: str | None
    qr_url: str | None
    online_mode: str
    data_conflict: bool
    version: str
    checked_date: date
    processing_time: str
    legal_basis: list[str]
    needs_verification: bool


class ChecklistItem(BaseModel):
    doc_id: str
    procedure_code: str
    name: str
    kind: str
    originals: int
    copies: int
    original_or_copy: str
    vneid_replaceable: bool
    photo_guide: PhotoGuide | None
    note_vi: str | None
    source: Source
    rule_ids: list[str] = []
    needs_verification: bool


class SkippedDoc(BaseModel):
    doc_id: str
    procedure_code: str
    name: str
    reason_vi: str
    source: Source
    rule_id: str


class StepItem(BaseModel):
    procedure_code: str
    procedure_name: str
    order: int
    text_vi: str
    image: str | None
    source: Source
    field_note_id: str | None
    needs_verification: bool


class FeeItem(BaseModel):
    procedure_code: str
    fee_id: str
    label_vi: str
    amount_vnd: int | None
    basis_vi: str
    source: Source
    needs_verification: bool


class FeesEstimate(BaseModel):
    items: list[FeeItem]
    total_vnd: int
    has_unknown: bool
    assumptions_vi: str


class NoteItem(BaseModel):
    id: str
    procedure_code: str | None
    text_vi: str
    source: Source
    rule_id: str | None = None
    needs_verification: bool = False


class PrepItemOut(BaseModel):
    id: str
    name: str
    note_vi: str
    source: Source
    needs_verification: bool


class TraceEntry(BaseModel):
    rule_id: str
    procedure_code: str
    effect: str
    target: str | None


class Plan(BaseModel):
    purpose_id: str
    purpose_name: str
    procedures_required: list[ProcedureOutcome]
    procedures_skipped: list[ProcedureOutcome]
    procedures_blocked: list[ProcedureOutcome]
    checklist: list[ChecklistItem]
    docs_not_required: list[SkippedDoc]
    counter_steps: list[StepItem]
    fees_estimate: FeesEstimate
    notes: list[NoteItem]
    prep_items: list[PrepItemOut]
    slots_used: dict[str, Any]
    trace: list[TraceEntry]
    disclaimer: str
    data_version: str
    data_checked_date: date
    generated_at: datetime
    needs_verification_count: int

    def signature(self) -> tuple[Any, ...]:
        """Dấu vân tay kết quả (bỏ qua ghi chú, phí) – dùng để quyết định có cần hỏi thêm không."""
        statuses = tuple(
            sorted(
                [(p.code, p.status) for p in self.procedures_required]
                + [(p.code, p.status) for p in self.procedures_skipped]
                + [(p.code, p.status) for p in self.procedures_blocked]
            )
        )
        docs = tuple(sorted(c.doc_id for c in self.checklist))
        return statuses, docs


# ------------------------------------------------------------- engine ----

@dataclass
class _ProcState:
    code: str
    role: str
    purpose_reason: str
    in_scope: bool
    docs: dict[str, tuple[Document, list[str]]] = field(default_factory=dict)
    skipped_docs: dict[str, tuple[Document, Rule]] = field(default_factory=dict)
    fees: list[Fee] = field(default_factory=list)
    skip_rule: Rule | None = None
    block_rule: Rule | None = None
    required_by: list[tuple[str, Rule]] = field(default_factory=list)
    notes: list[tuple[Rule, str]] = field(default_factory=list)
    fired: list[str] = field(default_factory=list)
    processed: bool = False


def _int_slot(ctx: dict[str, Any], name: str, default: int = 1) -> int:
    try:
        v = int(ctx.get(name) or default)
    except (TypeError, ValueError):
        v = default
    return max(1, v)


def _fee_amount(fee: Fee, pages: int, copies: int) -> int | None:
    if fee.kind == "free":
        return 0
    if fee.kind == "unknown":
        return None
    if fee.kind == "per_case":
        return fee.amount
    if fee.kind == "per_copy":
        return None if fee.amount is None else fee.amount * copies
    # per_page_tiered
    first = fee.first_pages_rate or 0
    nxt = fee.next_pages_rate or 0
    per_copy = min(pages, fee.first_pages_count) * first + max(pages - fee.first_pages_count, 0) * nxt
    if fee.cap_per_copy is not None:
        per_copy = min(per_copy, fee.cap_per_copy)
    return per_copy * copies


def _original_or_copy(doc: Document, copies_slot: int) -> tuple[str, int, int]:
    originals, copies = doc.originals, doc.copies
    if copies > 0:
        copies = max(copies, copies_slot)
    if doc.kind == "xuat_trinh":
        text = "Bản chính – đưa cán bộ xem rồi nhận lại" if originals else "Mang theo / mở sẵn để xuất trình"
    elif originals and copies:
        text = f"{originals} bản chính + {copies} bản sao"
    elif originals:
        text = f"{originals} bản chính – nộp lại"
    elif copies:
        text = f"{copies} bản photo/bản sao"
    else:
        text = "Chuẩn bị sẵn trên điện thoại"
    return text, originals, copies


def _purpose_source(bundle: DataBundle, purpose_id: str, why: str) -> Source:
    return Source(
        type="nhom_de_xuat",
        ref=f"Căn cứ câu trả lời của Ông/Bà cho nhu cầu “{bundle.purposes[purpose_id].name}”",
        note=why,
        checked_date=bundle.manifest.data_checked_date,
    )


def _proc_source(proc: Procedure, checked: date) -> Source:
    return Source(
        type="tthc" if proc.official_code else "van_ban",
        ref=proc.official_code or proc.official_name,
        url=proc.source_url,
        checked_date=checked,
        needs_verification=proc.needs_verification,
    )


def evaluate(
    bundle: DataBundle,
    purpose_id: str,
    slots: dict[str, Any] | None = None,
    *,
    as_of: date | None = None,
    now: datetime | None = None,
) -> Plan:
    if purpose_id not in bundle.purposes:
        raise KeyError(f"Không có mục đích '{purpose_id}'")
    purpose = bundle.purposes[purpose_id]
    slots = dict(slots or {})
    unknown_qids: list[str] = list(slots.pop("_unknown", []) or [])
    ctx: dict[str, Any] = {**purpose.default_slots}
    ctx.update({k: v for k, v in slots.items() if v is not None})
    ctx["purpose"] = purpose_id

    states: dict[str, _ProcState] = {}
    order: list[str] = []
    for pp in purpose.procedures:
        states[pp.code] = _ProcState(pp.code, pp.role, pp.why_vi, truthy(pp.include_when, ctx))
        order.append(pp.code)

    trace: list[TraceEntry] = []
    queue = [c for c in order if states[c].in_scope]

    def process(code: str) -> None:
        st = states[code]
        proc = bundle.procedures[code]
        ver = proc.active_version(as_of)
        docs_by_id = {d.id: d for d in ver.documents}
        st.docs = {d.id: (d, []) for d in ver.documents if d.default_required}
        st.skipped_docs, st.fees, st.notes, st.fired = {}, [f for f in ver.fees if f.applies_by_default], [], []
        st.skip_rule = st.block_rule = None
        forced = bool(st.required_by)
        for rule in sorted(ver.rules, key=lambda r: (r.priority, r.id)):
            if not truthy(rule.when, ctx):
                continue
            target = rule.target or code
            if rule.effect == "skip_procedure" and forced and target == code:
                # Bị thủ tục khác kéo theo → không bỏ qua; vẫn ghi trace.
                trace.append(TraceEntry(rule_id=rule.id, procedure_code=code, effect="overridden", target=target))
                continue
            st.fired.append(rule.id)
            trace.append(TraceEntry(rule_id=rule.id, procedure_code=code, effect=rule.effect, target=rule.target))
            if rule.effect == "skip_procedure":
                if target == code:
                    st.skip_rule = rule
                    break
                if target in states:
                    states[target].skip_rule = rule
            elif rule.effect == "block_procedure":
                st.block_rule = rule
                break
            elif rule.effect == "require_procedure":
                if target not in bundle.procedures:
                    raise KeyError(f"{rule.id}: thủ tục '{target}' không tồn tại")
                dep = states.get(target)
                if dep is None:
                    dep = _ProcState(target, "phu", "", False)
                    states[target] = dep
                    order.append(target)
                dep.required_by.append((code, rule))
                dep.processed = False
                queue.append(target)
            elif rule.effect == "require_doc":
                doc = docs_by_id[rule.target or ""]
                prev = st.docs.get(doc.id, (doc, []))[1]
                st.docs[doc.id] = (doc, [*prev, rule.id])
                st.skipped_docs.pop(doc.id, None)
            elif rule.effect == "skip_doc":
                doc = docs_by_id[rule.target or ""]
                st.docs.pop(doc.id, None)
                st.skipped_docs[doc.id] = (doc, rule)
            elif rule.effect == "add_note":
                st.notes.append((rule, rule.reason_vi))
            elif rule.effect == "set_fee":
                fee = next(f for f in ver.fees if f.id == rule.target)
                if fee not in st.fees:
                    st.fees.append(fee)
        st.processed = True

    guard = 0
    while queue:
        guard += 1
        if guard > 100:
            raise RuntimeError("Vòng lặp require_procedure không hội tụ")
        code = queue.pop(0)
        if states[code].processed:
            continue
        process(code)

    # ---------------------------------------------------------- dựng Plan --
    pages, copies = _int_slot(ctx, "pages"), _int_slot(ctx, "copies")
    required: list[ProcedureOutcome] = []
    skipped: list[ProcedureOutcome] = []
    blocked: list[ProcedureOutcome] = []
    checklist: list[ChecklistItem] = []
    not_required: list[SkippedDoc] = []
    steps: list[StepItem] = []
    fee_items: list[FeeItem] = []
    notes: list[NoteItem] = []

    for code in order:
        st = states[code]
        proc = bundle.procedures[code]
        ver = proc.active_version(as_of)
        display = f"{proc.folk_names[0].capitalize()} ({proc.official_name})" if proc.folk_names else proc.official_name
        base = dict(
            code=code,
            official_code=proc.official_code,
            official_name=proc.official_name,
            folk_name=proc.folk_names[0] if proc.folk_names else None,
            display_name=display,
            role=st.role,
            rule_ids=list(st.fired),
            required_by=[f"{c} ({r.id})" for c, r in st.required_by],
            source_url=proc.source_url,
            qr_url=proc.qr_url,
            online_mode=proc.online_mode,
            data_conflict=proc.data_conflict,
            version=ver.version,
            checked_date=ver.checked_date,
            processing_time=ver.processing_time,
            legal_basis=[lb.ref for lb in ver.legal_basis],
            needs_verification=proc.needs_verification,
        )
        if st.block_rule is not None:
            r = st.block_rule
            blocked.append(ProcedureOutcome(**base, status="blocked", reason_vi=r.reason_vi, source=r.source))
            continue
        if st.required_by:
            reason = "; ".join(r.reason_vi for _, r in st.required_by)
            status: Status = "required"
            src = st.required_by[0][1].source
        elif st.skip_rule is not None:
            skipped.append(
                ProcedureOutcome(**base, status="skipped", reason_vi=st.skip_rule.reason_vi, source=st.skip_rule.source)
            )
            continue
        elif not st.in_scope:
            skipped.append(
                ProcedureOutcome(
                    **base,
                    status="skipped",
                    reason_vi=st.purpose_reason,
                    source=_purpose_source(bundle, purpose_id, st.purpose_reason),
                )
            )
            continue
        else:
            status, reason, src = "required", st.purpose_reason, _proc_source(proc, ver.checked_date)
        required.append(ProcedureOutcome(**base, status=status, reason_vi=reason, source=src))

        for doc, rule_ids in st.docs.values():
            text, n_orig, n_copy = _original_or_copy(doc, copies)
            checklist.append(
                ChecklistItem(
                    doc_id=doc.id,
                    procedure_code=code,
                    name=doc.name,
                    kind=doc.kind,
                    originals=n_orig,
                    copies=n_copy,
                    original_or_copy=text,
                    vneid_replaceable=doc.vneid_replaceable,
                    photo_guide=doc.photo_guide,
                    note_vi=doc.note_vi,
                    source=doc.source,
                    rule_ids=rule_ids,
                    needs_verification=doc.needs_verification or doc.source.needs_verification,
                )
            )
        for doc, rule in st.skipped_docs.values():
            not_required.append(
                SkippedDoc(doc_id=doc.id, procedure_code=code, name=doc.name, reason_vi=rule.reason_vi,
                           source=rule.source, rule_id=rule.id)
            )
        for step in sorted(ver.counter_steps, key=lambda s: s.order):
            if truthy(step.when, ctx):
                steps.append(
                    StepItem(
                        procedure_code=code,
                        procedure_name=display,
                        order=step.order,
                        text_vi=step.text_vi,
                        image=step.image,
                        source=step.source,
                        field_note_id=step.field_note_id,
                        needs_verification=step.needs_verification or step.source.needs_verification,
                    )
                )
        for fee in st.fees:
            amount = _fee_amount(fee, pages, copies)
            fee_items.append(
                FeeItem(
                    procedure_code=code,
                    fee_id=fee.id,
                    label_vi=fee.label_vi,
                    amount_vnd=amount,
                    basis_vi=f"{copies} bản × {pages} trang" if fee.kind == "per_page_tiered"
                    else f"{copies} bản" if fee.kind == "per_copy" else "1 lần",
                    source=fee.source,
                    needs_verification=fee.needs_verification or fee.source.needs_verification,
                )
            )
        for rule, text in st.notes:
            notes.append(NoteItem(id=rule.id, procedure_code=code, text_vi=text, source=rule.source,
                                  rule_id=rule.id, needs_verification=rule.needs_verification))
        for n in ver.notes:
            notes.append(NoteItem(id=n.id, procedure_code=code, text_vi=n.text_vi, source=n.source,
                                  needs_verification=n.needs_verification))

    for qid in unknown_qids:
        q = bundle.questions.get(qid)
        if q is not None:
            notes.insert(0, NoteItem(id=f"UNKNOWN-{qid}", procedure_code=None, text_vi=q.unknown_note_vi,
                                     source=q.source, needs_verification=q.source.needs_verification))

    total = sum(f.amount_vnd for f in fee_items if f.amount_vnd is not None)
    prep = [PrepItemOut(id=p.id, name=p.name, note_vi=p.note_vi, source=p.source,
                        needs_verification=p.needs_verification) for p in purpose.prep_items]
    nv = sum(
        int(x.needs_verification)
        for group in (required, checklist, steps, fee_items, notes)
        for x in group  # type: ignore[attr-defined]
    )
    disclaimer = bundle.manifest.disclaimer_template.format(
        date=bundle.manifest.data_checked_date.strftime("%d/%m/%Y")
    )
    return Plan(
        purpose_id=purpose_id,
        purpose_name=purpose.name,
        procedures_required=required,
        procedures_skipped=skipped,
        procedures_blocked=blocked,
        checklist=checklist,
        docs_not_required=not_required,
        counter_steps=steps,
        fees_estimate=FeesEstimate(
            items=fee_items,
            total_vnd=total,
            has_unknown=any(f.amount_vnd is None for f in fee_items),
            assumptions_vi=f"Ước tính cho {copies} bản, {pages} trang mỗi bản. Phí thực tế theo số trang/bản bạn làm.",
        ),
        notes=notes,
        prep_items=prep,
        slots_used={k: v for k, v in ctx.items() if k != "purpose"},
        trace=trace,
        disclaimer=disclaimer,
        data_version=bundle.data_version,
        data_checked_date=bundle.manifest.data_checked_date,
        generated_at=now or datetime.now(),
        needs_verification_count=nv,
    )
