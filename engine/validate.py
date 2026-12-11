"""`python -m engine.validate data/` – kiểm tra kho dữ liệu.

Kiểm tra: schema Pydantic; mọi rule/document/fee/step/note có source; id duy nhất; mọi tham
chiếu (procedure code, doc id, fee id, question id, field_note_id) tồn tại; biểu thức JSON-logic
hợp lệ; câu hỏi có slot được rule dùng tới. Cảnh báo danh sách needs_verification.
Mã thoát 1 nếu có lỗi.
"""

from __future__ import annotations

import sys
from dataclasses import dataclass, field
from pathlib import Path

from pydantic import ValidationError

from .loader import DEFAULT_DATA_DIR, bundle_from_raw, content_hash, load_raw
from .logic import LogicError, check, variables


@dataclass
class Report:
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    needs_verification: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.errors


def validate(data_dir: Path) -> Report:
    rep = Report()
    try:
        raw = load_raw(data_dir)
        bundle = bundle_from_raw(raw, content_hash(data_dir))
    except ValidationError as e:
        rep.errors.append(f"Sai schema: {e}")
        return rep
    except (OSError, ValueError) as e:
        rep.errors.append(f"Không đọc được dữ liệu: {e}")
        return rep

    def expr(where: str, e: object) -> None:
        try:
            check(e)
        except LogicError as ex:
            rep.errors.append(f"{where}: biểu thức lỗi – {ex}")

    def nv(flag: bool, where: str) -> None:
        if flag:
            rep.needs_verification.append(where)

    known_slots = {q.slot for q in bundle.questions.values()}
    known_slots |= {sp.slot for sp in bundle.lexicon.slot_patterns}
    known_slots |= set(bundle.lexicon.numeric_patterns)
    for p in bundle.purposes.values():
        known_slots |= set(p.default_slots)
    known_slots |= {"purpose"}

    def slots_ok(where: str, e: object) -> None:
        for v in variables(e):
            if v not in known_slots:
                rep.errors.append(f"{where}: slot '{v}' không có câu hỏi/lexicon nào đặt giá trị")

    doc_ids: set[str] = set()
    rule_ids: set[str] = set()
    for code, proc in bundle.procedures.items():
        nv(proc.needs_verification, f"Thủ tục {code}")
        if proc.data_conflict and not proc.data_conflict_note:
            rep.errors.append(f"{code}: data_conflict=true nhưng thiếu data_conflict_note")
        for ver in proc.versions:
            w = f"{code}@{ver.version}"
            if not ver.legal_basis:
                rep.errors.append(f"{w}: thiếu legal_basis")
            for lb in ver.legal_basis:
                nv(lb.needs_verification, f"{w} căn cứ: {lb.ref}")
            local_docs = {d.id for d in ver.documents}
            local_fees = {f.id for f in ver.fees}
            for d in ver.documents:
                if d.id in doc_ids:
                    rep.errors.append(f"{w}: doc id trùng {d.id}")
                doc_ids.add(d.id)
                nv(d.needs_verification or d.source.needs_verification, f"{w} giấy tờ {d.id}")
            for f in ver.fees:
                nv(f.needs_verification or f.source.needs_verification, f"{w} phí {f.id}")
                if f.kind in ("per_copy", "per_case") and f.amount is None:
                    rep.errors.append(f"{w}: phí {f.id} thiếu amount")
            for r in ver.rules:
                if r.id in rule_ids:
                    rep.errors.append(f"{w}: rule id trùng {r.id}")
                rule_ids.add(r.id)
                expr(f"{w} rule {r.id}", r.when)
                slots_ok(f"{w} rule {r.id}", r.when)
                nv(r.needs_verification or r.source.needs_verification, f"{w} rule {r.id}")
                if r.effect in ("require_doc", "skip_doc") and r.target not in local_docs:
                    rep.errors.append(f"{w} rule {r.id}: doc '{r.target}' không thuộc thủ tục")
                if r.effect in ("require_procedure", "skip_procedure", "block_procedure") and r.target \
                        and r.target not in bundle.procedures:
                    rep.errors.append(f"{w} rule {r.id}: thủ tục '{r.target}' không tồn tại")
                if r.effect == "require_procedure" and not r.target:
                    rep.errors.append(f"{w} rule {r.id}: require_procedure cần target")
                if r.effect == "set_fee" and r.target not in local_fees:
                    rep.errors.append(f"{w} rule {r.id}: phí '{r.target}' không tồn tại")
            for s in ver.counter_steps:
                expr(f"{w} bước {s.order}", s.when)
                slots_ok(f"{w} bước {s.order}", s.when)
                if s.field_note_id and s.field_note_id not in bundle.field_notes:
                    rep.errors.append(f"{w} bước {s.order}: field_note '{s.field_note_id}' không tồn tại")
                nv(s.needs_verification or s.source.needs_verification, f"{w} bước tại quầy {s.order}")
            for n in ver.notes:
                nv(n.needs_verification or n.source.needs_verification, f"{w} ghi chú {n.id}")
            if not ver.raw_components and ver.raw_components_note:
                rep.warnings.append(f"{w}: raw_components còn trống – {ver.raw_components_note.strip()[:80]}…")
        if proc.qr_url is None:
            rep.warnings.append(f"{code}: chưa có qr_url (nhóm điền URL thật quét từ mã QR tại quầy)")

    for pid, p in bundle.purposes.items():
        for pp in p.procedures:
            if pp.code not in bundle.procedures:
                rep.errors.append(f"Mục đích {pid}: thủ tục '{pp.code}' không tồn tại")
            expr(f"Mục đích {pid} include_when {pp.code}", pp.include_when)
            slots_ok(f"Mục đích {pid} include_when {pp.code}", pp.include_when)
        for qid in p.question_ids:
            if qid not in bundle.questions:
                rep.errors.append(f"Mục đích {pid}: câu hỏi '{qid}' không tồn tại")
        for it in p.prep_items:
            nv(it.needs_verification or it.source.needs_verification, f"Mục đích {pid} chuẩn bị {it.id}")

    for q in bundle.questions.values():
        expr(f"Câu hỏi {q.id}", q.asked_if)
        if q.safe_default not in {o.value for o in q.options}:
            rep.errors.append(f"Câu hỏi {q.id}: safe_default '{q.safe_default}' không thuộc options")

    for fn in bundle.field_notes.values():
        for c in fn.procedure_codes:
            if c not in bundle.procedures:
                rep.errors.append(f"Ghi chú thực địa {fn.id}: thủ tục '{c}' không tồn tại")

    import re as _re

    for t in bundle.templates.values():
        for d in t.applies_to_docs:
            if d not in doc_ids:
                rep.errors.append(f"Mẫu {t.id}: giấy tờ '{d}' không tồn tại")
        for c in t.procedure_codes:
            if c not in bundle.procedures:
                rep.errors.append(f"Mẫu {t.id}: thủ tục '{c}' không tồn tại")
        page_nos = {p.page for p in t.pages}
        for f in t.fields:
            if f.page not in page_nos:
                rep.errors.append(f"Mẫu {t.id}: mục '{f.label}' ở trang {f.page} không có trong pages")
        for o in t.obsolete_rules:
            try:
                _re.compile(o.pattern)
            except _re.error as ex:
                rep.errors.append(f"Mẫu {t.id}: regex lỗi '{o.pattern}' – {ex}")
            if _re.search(o.pattern, t.form_code.lower()):
                rep.errors.append(f"Mẫu {t.id}: quy tắc mẫu cũ khớp cả ký hiệu mẫu hiện hành {t.form_code}")
        entry_ids: set[str] = set()
        groups: dict[str, int] = {}
        for e in t.entries:
            if e.id in entry_ids:
                rep.errors.append(f"Mẫu {t.id}: ô '{e.id}' trùng id")
            entry_ids.add(e.id)
            if e.page not in page_nos:
                rep.errors.append(f"Mẫu {t.id}: ô '{e.id}' ở trang {e.page} không có trong pages")
            if e.group:
                groups[e.group] = groups.get(e.group, 0) + 1
                if e.required:
                    rep.errors.append(f"Mẫu {t.id}: ô '{e.id}' thuộc nhóm '{e.group}' thì required phải là false")
        for g, n in groups.items():
            if n < 2:
                rep.errors.append(f"Mẫu {t.id}: nhóm ô '{g}' chỉ có {n} ô")
        if not t.auto_check and not t.portal_links:
            rep.errors.append(f"Mẫu {t.id}: chưa đối chiếu tự động thì phải có đường dẫn Cổng để người dùng tự đối chiếu")
        for link in t.portal_links:
            if not link.url.startswith("https://vpcp.dichvucong.gov.vn/") or link.code not in link.url:
                rep.errors.append(f"Mẫu {t.id}: đường dẫn Cổng '{link.url}' không đúng mẫu vpcp / mã {link.code}")
            owners = [p for p in bundle.procedures.values() if p.official_code == link.code]
            if t.procedure_codes and not any(p.code in t.procedure_codes for p in owners):
                rep.errors.append(f"Mẫu {t.id}: mã {link.code} không phải mã thủ tục của {t.procedure_codes}")
            nv(link.needs_verification, f"Mẫu {t.id} – đường dẫn {link.code}")
        nv(t.needs_verification or t.source.needs_verification, f"Mẫu {t.id}")

    tc_ids: set[str] = set()
    for tc in bundle.testcases:
        if tc.id in tc_ids:
            rep.errors.append(f"TestCase trùng id {tc.id}")
        tc_ids.add(tc.id)
        if tc.purpose_id not in bundle.purposes:
            rep.errors.append(f"{tc.id}: purpose '{tc.purpose_id}' không tồn tại")
        e = tc.expected
        for c in [*e.procedures_required, *e.procedures_skipped, *e.procedures_blocked]:
            if c not in bundle.procedures:
                rep.errors.append(f"{tc.id}: thủ tục '{c}' không tồn tại")
        for d in [*e.docs_required, *e.docs_not_required]:
            if d not in doc_ids:
                rep.errors.append(f"{tc.id}: giấy tờ '{d}' không tồn tại")
        for k in tc.slots:
            if k not in known_slots:
                rep.errors.append(f"{tc.id}: slot '{k}' không xác định")
    if len(bundle.testcases) < 30:
        rep.warnings.append(f"Mới có {len(bundle.testcases)} TestCase (mục tiêu ≥ 30)")
    return rep


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    data_dir = Path(argv[0]) if argv else DEFAULT_DATA_DIR
    rep = validate(data_dir)
    for e in rep.errors:
        print(f"[LỖI] {e}")
    for w in rep.warnings:
        print(f"[CẢNH BÁO] {w}")
    print(f"\nCần xác minh ({len(rep.needs_verification)} mục) – xem `python -m engine.validate --list`:")
    if "--list" in argv:
        for n in rep.needs_verification:
            print(f"  - {n}")
    print(f"\nKết quả: {'OK' if rep.ok else 'CÓ LỖI'} – {len(rep.errors)} lỗi, {len(rep.warnings)} cảnh báo")
    return 0 if rep.ok else 1


if __name__ == "__main__":
    sys.exit(main())
