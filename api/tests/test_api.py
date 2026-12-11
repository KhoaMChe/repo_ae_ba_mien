from __future__ import annotations

import os

os.environ.setdefault("PLAN_DB", ":memory:")
os.environ["ADMIN_PASSWORD"] = "test-pass"

from fastapi.testclient import TestClient  # noqa: E402

from api.main import app  # noqa: E402

client = TestClient(app)


def test_health():
    r = client.get("/health")
    assert r.status_code == 200 and r.json()["ok"]


def test_full_flow_cong_chung_bang():
    r = client.post("/intent", json={"text": "công chứng bằng"})
    body = r.json()
    assert body["intent_id"] == "sao_y_giay_to"
    purpose = body["intent_id"]
    answers: dict[str, str] = dict(body["slots"])
    asked: list[str] = []
    q = body["question"]
    for _ in range(6):
        if q is None:
            break
        asked.append(q["id"])
        answers[q["slot"]] = "no"
        r = client.post("/plan", json={"purpose_id": purpose, "answers": answers, "asked": asked})
        data = r.json()
        if data["type"] == "plan":
            break
        q = data["question"]
    r = client.post("/plan", json={"purpose_id": purpose, "answers": answers, "asked": asked})
    data = r.json()
    assert data["type"] == "plan"
    plan_id = data["plan_id"]
    assert data["plan"]["procedures_required"][0]["code"] == "2.000815"
    assert client.get(f"/plan/{plan_id}").status_code == 200
    txt = client.get(f"/plan/{plan_id}/share-text").text
    assert len(txt) <= 1000 and "Thông tin để tham khảo" in txt


def test_intent_accepts_slots_from_procedure_hints():
    # Hồi quy: "công chứng bằng ... xin việc" đặt need_copy_cert từ gợi ý thủ tục.
    r = client.post("/intent", json={"text": "Tôi cần công chứng bằng đại học để nộp hồ sơ xin việc"})
    assert r.status_code == 200
    assert r.json()["intent_id"] == "xin_viec_nhap_hoc"
    assert r.json()["question"] is not None


def test_intent_all_golden_inputs_accepted():
    from engine import load_bundle

    for tc in load_bundle().testcases:
        if tc.input_text:
            assert client.post("/intent", json={"text": tc.input_text}).status_code == 200, tc.id


def test_plan_rejects_free_text_answers():
    r = client.post("/plan", json={"purpose_id": "sao_y_giay_to", "answers": {"requester": "Nguyễn Văn A 0123"}})
    assert r.status_code == 422


def test_procedures_and_history():
    assert any(p["code"] == "2.000815" for p in client.get("/procedures").json())
    assert client.get("/procedures/2.000815").json()["history"]


def test_eval_run_all_pass():
    out = client.get("/eval/run").json()
    assert out["total"] >= 30 and out["failed"] == 0


def test_admin_requires_password():
    assert client.get("/admin/summary").status_code == 401
    assert client.get("/admin/summary", headers={"X-Admin-Password": "test-pass"}).status_code == 200


def test_templates_endpoint():
    ts = client.get("/templates").json()
    codes = {t["form_code"] for t in ts}
    assert {"02/2026/LLTP", "03/2026/LLTP"} <= codes
    t = client.get("/templates/TPL_LLTP_02_2026").json()
    assert t["title"] == "TỜ KHAI YÊU CẦU CẤP PHIẾU LÝ LỊCH TƯ PHÁP"
    assert len(t["fields"]) == 19 and t["source"]["ref"]
    assert client.get("/templates/khong-co").status_code == 404


def test_templates_five_documents_with_fill_entries_and_portal_links():
    ts = {t["id"]: t for t in client.get("/templates").json()}
    assert len(ts) == 5
    auto = [t for t in ts.values() if t["auto_check"]]
    assert {t["id"] for t in auto} == {"TPL_LLTP_02_2026", "TPL_LLTP_03_2026", "TPL_GKSK_03_2026"}
    for t in auto:
        assert t["entries"], t["id"]
        assert all(e["page"] in {p["page"] for p in t["pages"]} for e in t["entries"])
    # Giấy chưa có văn bản gốc: không đối chiếu tự động, bắt buộc có đường dẫn vpcp để tự đối chiếu.
    for t in ts.values():
        if not t["auto_check"]:
            assert not t["fields"] and t["portal_links"]
        for link in t["portal_links"]:
            assert link["url"] == (
                "https://vpcp.dichvucong.gov.vn/p/home/dvc-tthc-thu-tuc-hanh-chinh-chi-tiet.html?ma_thu_tuc=" + link["code"]
            )
    assert ts["TPL_LLTP_02_2026"]["portal_links"][0]["code"] == "3.000333"
    assert ts["TPL_HT_TRICH_LUC"]["portal_links"][0]["code"] == "2.000635"
