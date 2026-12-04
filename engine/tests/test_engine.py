from __future__ import annotations

from pathlib import Path

import pytest

from engine import apply_answers, detect_intent, evaluate, load_bundle, next_question, share_text
from engine.golden import missing_sources, run_case
from engine.logic import LogicError, evaluate as logic_eval
from engine.normalize import normalize, phrase_match
from engine.validate import validate

DATA = Path(__file__).resolve().parents[2] / "data"
BUNDLE = load_bundle(DATA)


# --------------------------------------------------------------- golden ----

@pytest.mark.parametrize("tc", BUNDLE.testcases, ids=[t.id for t in BUNDLE.testcases])
def test_golden(tc):
    res = run_case(BUNDLE, tc)
    assert res.passed, "\n".join(res.diffs)


def test_at_least_30_cases():
    assert len(BUNDLE.testcases) >= 30


def test_data_validates():
    rep = validate(DATA)
    assert rep.ok, rep.errors


# ---------------------------------------------------------------- logic ----

def test_logic_ops():
    ctx = {"a": "yes", "n": 3}
    assert logic_eval({"==": [{"var": "a"}, "yes"]}, ctx)
    assert logic_eval({"and": [{"!=": [{"var": "b"}, "yes"]}, {">": [{"var": "n"}, 2]}]}, ctx)
    assert logic_eval({"in": [{"var": "b"}, ["x", None]]}, ctx)
    assert not logic_eval({"<": [{"var": "missing"}, 1]}, ctx)


def test_logic_rejects_unknown_operator():
    with pytest.raises(LogicError):
        logic_eval({"__import__": ["os"]}, {})


# ------------------------------------------------------------ normalize ----

def test_normalize_tone_styles():
    assert normalize("Tẩy xoá") == normalize("tẩy xóa")
    assert normalize("quý") == "quý"


def test_phrase_match_without_accents_only_when_user_types_without_accents():
    assert phrase_match("sao y bang dai hoc", "sao y bằng")
    assert not phrase_match("nhờ ba tôi", "nhờ bà")


# ---------------------------------------------------------- determinism ----

def test_same_input_same_output():
    slots = {"receiver_accepts_photo_compare": "no", "need_birth_cert": "yes", "has_birth_cert_original": "no"}
    a = evaluate(BUNDLE, "xin_viec_nhap_hoc", slots).model_dump(exclude={"generated_at"})
    b = evaluate(BUNDLE, "xin_viec_nhap_hoc", slots).model_dump(exclude={"generated_at"})
    assert a == b


def test_every_output_item_has_source():
    for tc in BUNDLE.testcases:
        plan = evaluate(BUNDLE, tc.purpose_id, apply_answers(BUNDLE, tc.slots))
        assert missing_sources(plan) == [], tc.id


def test_disclaimer_always_present():
    plan = evaluate(BUNDLE, "sao_y_giay_to", {})
    assert "Thông tin để tham khảo, cập nhật ngày 03/12/2026" in plan.disclaimer


# -------------------------------------------------------------- clarify ----

def _walk(purpose: str, answer: str = "no") -> list[str]:
    answers: dict[str, str] = {}
    asked: list[str] = []
    while (nq := next_question(BUNDLE, purpose, apply_answers(BUNDLE, answers), asked)) is not None:
        asked.append(nq.question.id)
        answers[nq.question.slot] = answer if answer in {o.value for o in nq.question.options} \
            else nq.question.options[0].value
    return asked


def test_clarify_max_five_questions():
    for pid in BUNDLE.purposes:
        for ans in ("yes", "no", "unknown"):
            assert len(_walk(pid, ans)) <= BUNDLE.manifest.max_questions


def test_clarify_only_asks_relevant_questions():
    asked = _walk("sao_y_giay_to", "no")
    assert "Q_RECEIVER_PHOTO" in asked
    assert "Q_REQUESTER" not in asked  # không liên quan tới sao y
    assert _walk("chung_thuc_chu_ky") == []  # không câu nào làm thay đổi kết quả


def test_clarify_skips_question_already_answered_from_text():
    det = detect_intent(BUNDLE, "nhờ em ruột đi xin trích lục khai sinh", use_llm=False)
    nq = next_question(BUNDLE, det["intent_id"], det["slots"], [])
    assert nq is not None and nq.question.slot != "requester"


# --------------------------------------------------------------- intent ----

@pytest.mark.parametrize(
    "text,intent",
    [
        ("sao y", "sao_y_giay_to"),
        ("photo công chứng bảng điểm", "sao_y_giay_to"),
        ("xin lại giấy khai sinh", "trich_luc_khai_sinh"),
        ("công chứng bằng để nộp hồ sơ xin việc", "xin_viec_nhap_hoc"),
        ("xác nhận sơ yếu lý lịch", "chung_thuc_chu_ky"),
    ],
)
def test_intent_examples(text, intent):
    assert detect_intent(BUNDLE, text, use_llm=False)["intent_id"] == intent


def test_unrelated_text_has_no_intent():
    assert detect_intent(BUNDLE, "thời tiết hôm nay thế nào", use_llm=False)["intent_id"] is None


# ---------------------------------------------------------------- share ----

def test_share_text_limit():
    plan = evaluate(BUNDLE, "xin_viec_nhap_hoc", {"need_birth_cert": "yes", "requester": "other"})
    txt = share_text(plan, "https://example.org/ke-hoach/abc")
    assert len(txt) <= 1000
    assert plan.disclaimer in txt
