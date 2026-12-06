"""FastAPI cho Trợ lý chuẩn bị hồ sơ. Chạy: uvicorn api.main:app --reload (từ thư mục gốc repo).

Biến môi trường:
  DATA_BACKEND=yaml|sqlite (mặc định yaml), DATA_DIR, KNOWLEDGE_DB
  PLAN_DB (mặc định api/plans.db), CORS_ORIGINS (phân cách bởi dấu phẩy)
  ADMIN_PASSWORD (bảo vệ /admin/*), PUBLIC_WEB_URL (để tạo link trong văn bản chia sẻ)
  LLM_PROVIDER (mặc định tắt), DEMO_OFFLINE=1 (tắt LLM)
"""

from __future__ import annotations

import os
import secrets
from pathlib import Path
from typing import Any, Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from engine import apply_answers, detect_intent, evaluate, next_question, share_text
from engine.golden import run_all
from engine.llm import allowed_slot_values
from engine.loader import DataBundle
from engine.repository import DataRepository, SqliteRepository, YamlRepository
from engine.rules import Plan
from engine.schema import ClarifyQuestion
from engine.validate import validate

from .store import PlanStore

ROOT = Path(__file__).resolve().parent.parent


def make_repository() -> DataRepository:
    if os.getenv("DATA_BACKEND", "yaml") == "sqlite":
        return SqliteRepository(os.getenv("KNOWLEDGE_DB", str(ROOT / "api" / "knowledge.db")))
    return YamlRepository(os.getenv("DATA_DIR", str(ROOT / "data")))


repo = make_repository()
store = PlanStore(os.getenv("PLAN_DB", str(ROOT / "api" / "plans.db")))

app = FastAPI(
    title="Trợ lý chuẩn bị hồ sơ – API",
    description="AI chỉ dùng để hiểu câu hỏi. Thủ tục, giấy tờ, phí sinh 100% từ bộ luật tất định có dẫn nguồn.",
    version="0.1.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:3000").split(",")],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


def bundle() -> DataBundle:
    return repo.get_bundle()


# ---------------------------------------------------------------- models ----

class IntentIn(BaseModel):
    text: str = Field(min_length=1, max_length=500)


class QuestionOut(BaseModel):
    id: str
    slot: str
    text_vi: str
    help_vi: str | None
    answer_type: str
    options: list[dict[str, str]]
    allow_unknown: bool = True


class Progress(BaseModel):
    step: int
    total: int


class PlanIn(BaseModel):
    purpose_id: str
    answers: dict[str, str | int] = {}
    asked: list[str] = []


class PlanResponse(BaseModel):
    type: Literal["question", "plan"]
    question: QuestionOut | None = None
    progress: Progress | None = None
    plan_id: str | None = None
    plan: Plan | None = None


def _q_out(q: ClarifyQuestion) -> QuestionOut:
    return QuestionOut(
        id=q.id, slot=q.slot, text_vi=q.text_vi, help_vi=q.help_vi, answer_type=q.answer_type,
        options=[{"value": o.value, "label_vi": o.label_vi} for o in q.options],
    )


def _clean_answers(b: DataBundle, answers: dict[str, Any]) -> dict[str, Any]:
    """Chỉ nhận slot đã biết với giá trị liệt kê (không nhận văn bản tự do → không lưu dữ liệu cá nhân)."""
    allowed = allowed_slot_values(b)
    out: dict[str, Any] = {}
    for k, v in answers.items():
        if k in ("pages", "copies"):
            try:
                n = int(v)
            except (TypeError, ValueError):
                raise HTTPException(422, f"{k} phải là số") from None
            if not 1 <= n <= 100:
                raise HTTPException(422, f"{k} phải trong 1..100")
            out[k] = n
        elif k in allowed and (str(v) in allowed[k] or v == "unknown"):
            out[k] = str(v)
        else:
            raise HTTPException(422, f"Câu trả lời không hợp lệ: {k}={v!r}")
    return out


# ------------------------------------------------------------- endpoints ----

@app.get("/health")
def health() -> dict[str, Any]:
    b = bundle()
    return {"ok": True, "data_version": b.data_version, "llm": os.getenv("LLM_PROVIDER") or None}


@app.get("/purposes")
def purposes() -> list[dict[str, Any]]:
    return [{"id": p.id, "kind": p.kind, "name": p.name, "description": p.description}
            for p in bundle().purposes.values()]


@app.post("/intent")
def intent(body: IntentIn) -> dict[str, Any]:
    b = bundle()
    det = detect_intent(b, body.text)
    out: dict[str, Any] = {**det, "question": None, "progress": None}
    if det["intent_id"]:
        out["purpose_name"] = b.purposes[det["intent_id"]].name
        slots = _clean_answers(b, {k: v for k, v in det["slots"].items()})
        out["slots"] = slots
        nq = next_question(b, det["intent_id"], slots, [])
        if nq:
            out["question"] = _q_out(nq.question)
            out["progress"] = Progress(step=1, total=nq.estimated_total)
    return out


@app.post("/plan", response_model=PlanResponse)
def plan(body: PlanIn) -> PlanResponse:
    b = bundle()
    if body.purpose_id not in b.purposes:
        raise HTTPException(404, "Không có mục đích này")
    answers = _clean_answers(b, body.answers)
    asked = [q for q in body.asked if q in b.questions]
    slots = apply_answers(b, answers)
    nq = next_question(b, body.purpose_id, slots, asked)
    if nq is not None:
        return PlanResponse(type="question", question=_q_out(nq.question),
                            progress=Progress(step=len(asked) + 1, total=nq.estimated_total))
    p = evaluate(b, body.purpose_id, slots)
    plan_id = store.save(body.purpose_id, answers, p.model_dump(mode="json"))
    return PlanResponse(type="plan", plan_id=plan_id, plan=p)


@app.get("/plan/{plan_id}")
def get_plan(plan_id: str) -> dict[str, Any]:
    rec = store.get(plan_id)
    if rec is None:
        raise HTTPException(404, "Kế hoạch không tồn tại hoặc đã hết hạn (7 ngày)")
    return rec


@app.get("/plan/{plan_id}/share-text", response_class=PlainTextResponse)
def plan_share_text(plan_id: str) -> str:
    rec = store.get(plan_id)
    if rec is None:
        raise HTTPException(404, "Kế hoạch không tồn tại hoặc đã hết hạn")
    base = os.getenv("PUBLIC_WEB_URL", "http://localhost:3000").rstrip("/")
    return share_text(Plan.model_validate(rec["plan"]), f"{base}/ke-hoach/{plan_id}")


@app.get("/procedures")
def procedures() -> list[dict[str, Any]]:
    out = []
    for p in bundle().procedures.values():
        v = p.active_version()
        out.append({
            "code": p.code, "official_code": p.official_code, "official_name": p.official_name,
            "folk_names": p.folk_names, "field": p.field, "online_mode": p.online_mode,
            "data_conflict": p.data_conflict, "needs_verification": p.needs_verification,
            "version": v.version, "effective_date": v.effective_date, "checked_date": v.checked_date,
            "approved_by": v.approved_by, "versions": len(p.versions), "source_url": p.source_url,
        })
    return out


@app.get("/procedures/{code}")
def procedure(code: str) -> dict[str, Any]:
    b = bundle()
    if code not in b.procedures:
        raise HTTPException(404, "Không có thủ tục này")
    p = b.procedures[code]
    return {**p.model_dump(mode="json"),
            "history": [{"version": v.version, "effective_date": v.effective_date, "checked_date": v.checked_date,
                         "approved_by": v.approved_by, "changelog": v.changelog} for v in p.versions]}


@app.get("/templates")
def templates() -> list[dict[str, Any]]:
    """Mẫu giấy tờ chính thức để đối chiếu ảnh. Ảnh người dùng KHÔNG gửi về máy chủ – đối chiếu chạy trên trình duyệt."""
    return [t.model_dump(mode="json") for t in bundle().templates.values()]


@app.get("/templates/{template_id}")
def template(template_id: str) -> dict[str, Any]:
    t = bundle().templates.get(template_id)
    if t is None:
        raise HTTPException(404, "Không có mẫu này")
    return t.model_dump(mode="json")


@app.get("/eval/run")
def eval_run() -> dict[str, Any]:
    return run_all(bundle())


# ----------------------------------------------------------------- admin ----

def require_admin(x_admin_password: str | None = Header(default=None)) -> None:
    expected = os.getenv("ADMIN_PASSWORD")
    if not expected:
        raise HTTPException(503, "Chưa cấu hình ADMIN_PASSWORD")
    if not x_admin_password or not secrets.compare_digest(x_admin_password, expected):
        raise HTTPException(401, "Sai mật khẩu quản trị")


@app.get("/admin/summary", dependencies=[Depends(require_admin)])
def admin_summary() -> dict[str, Any]:
    rep = validate(ROOT / "data") if isinstance(repo, YamlRepository) else None
    return {
        "data_version": bundle().data_version,
        "procedures": procedures(),
        "validation": None if rep is None else {
            "ok": rep.ok, "errors": rep.errors, "warnings": rep.warnings,
            "needs_verification": rep.needs_verification,
        },
        "field_notes": [f.model_dump(mode="json") for f in bundle().field_notes.values()],
    }


@app.get("/admin/check", dependencies=[Depends(require_admin)])
def admin_check(_: str | None = Query(default=None)) -> dict[str, bool]:
    return {"ok": True}
