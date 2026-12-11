"""Pydantic v2 schema cho kho tri thức thủ tục (khớp ERD Mục 4.7 tài liệu tổng quan).

Mọi thực thể đều `extra="forbid"` để bắt lỗi gõ sai field trong YAML.
Biểu thức điều kiện (`when`, `asked_if`, `include_when`) dùng tập con JSON-logic, xem `logic.py`.
"""

from __future__ import annotations

from datetime import date
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

# Biểu thức JSON-logic: dict hoặc hằng bool.
Expr = dict[str, Any] | bool


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


# ---------------------------------------------------------------- nguồn ----

SourceType = Literal["tthc", "van_ban", "thuc_dia", "cong_dvc", "nhom_de_xuat"]


class Source(StrictModel):
    """Nguồn trích dẫn. Mọi item đầu ra phải có Source."""

    type: SourceType
    ref: str = Field(min_length=1, description="Mã TTHC hoặc điều/khoản văn bản")
    url: str | None = None
    checked_date: date
    needs_verification: bool = False
    note: str | None = None


class LegalRef(StrictModel):
    ref: str
    url: str | None = None
    needs_verification: bool = False
    note: str | None = None


# ------------------------------------------------------------- thủ tục ----

class Fee(StrictModel):
    """Một khoản phí/lệ phí.

    kind:
    - per_page_tiered: `first_pages_rate` cho `first_pages_count` trang đầu, `next_pages_rate`
      cho mỗi trang tiếp theo, trần `cap_per_copy` mỗi bản; nhân số bản (`copies`).
    - per_copy: `amount` × số bản.
    - per_case: `amount` một lần.
    - free: 0đ.
    - unknown: chưa xác minh được số tiền.
    """

    id: str
    label_vi: str
    kind: Literal["per_page_tiered", "per_copy", "per_case", "free", "unknown"]
    amount: int | None = None
    first_pages_rate: int | None = None
    first_pages_count: int = 2
    next_pages_rate: int | None = None
    cap_per_copy: int | None = None
    applies_by_default: bool = True
    source: Source
    needs_verification: bool = False


class PhotoGuide(StrictModel):
    sides: list[Literal["mat_truoc", "mat_sau", "tat_ca_trang"]]
    tips_vi: list[str]
    sample_good: str | None = None
    sample_bad: str | None = None


class Document(StrictModel):
    id: str
    name: str
    kind: Literal["nop", "xuat_trinh"]
    originals: int = Field(ge=0)
    copies: int = Field(ge=0)
    vneid_replaceable: bool = False
    photo_guide: PhotoGuide | None = None
    default_required: bool = True
    note_vi: str | None = None
    source: Source
    needs_verification: bool = False


RuleEffect = Literal[
    "require_doc",
    "skip_doc",
    "skip_procedure",
    "require_procedure",
    "block_procedure",
    "add_note",
    "set_fee",
]


class Rule(StrictModel):
    id: str
    when: Expr
    effect: RuleEffect
    target: str | None = Field(
        default=None,
        description="doc id / procedure code / fee id; None = chính thủ tục chứa rule",
    )
    reason_vi: str
    source: Source
    priority: int = 100
    needs_verification: bool = False


class CounterStep(StrictModel):
    order: int
    text_vi: str
    image: str | None = None
    when: Expr = True
    source: Source
    field_note_id: str | None = None
    needs_verification: bool = False


class Note(StrictModel):
    id: str
    text_vi: str
    source: Source
    needs_verification: bool = False


class RawComponent(StrictModel):
    """Một dòng 'thành phần hồ sơ' nguyên văn trên Cổng (phục vụ RQ3)."""

    line_no: int
    text: str
    originals: int | None = None
    copies: int | None = None
    mandatory_flag: bool | None = None


class ProcedureVersion(StrictModel):
    version: str
    effective_date: date
    checked_date: date
    legal_basis: list[LegalRef]
    approved_by: str | None = None
    changelog: str | None = None
    fees: list[Fee] = []
    processing_time: str
    processing_time_note: str | None = None
    documents: list[Document] = []
    rules: list[Rule] = []
    counter_steps: list[CounterStep] = []
    notes: list[Note] = []
    raw_components: list[RawComponent] = []
    raw_components_note: str | None = None


OnlineMode = Literal["truc_tiep", "mot_phan", "toan_trinh"]


class OnlineModeObservation(StrictModel):
    value: OnlineMode
    observed_at: str
    source: Source


class Procedure(StrictModel):
    code: str = Field(description="Mã TTHC (vd 2.000815) hoặc id nội bộ khi chưa xác minh mã")
    official_code: str | None = None
    official_name: str
    folk_names: list[str] = []
    is_tthc: bool = True
    level: str
    field: str
    agency: str
    source_url: str | None = None
    qr_url: str | None = Field(
        default=None, description="URL thật quét từ mã QR tại quầy. KHÔNG tự tạo."
    )
    online_mode: OnlineMode
    online_mode_observations: list[OnlineModeObservation] = []
    data_conflict: bool = False
    data_conflict_note: str | None = None
    needs_verification: bool = False
    versions: list[ProcedureVersion] = Field(min_length=1)

    def active_version(self, as_of: date | None = None) -> ProcedureVersion:
        """Phiên bản có hiệu lực mới nhất tại ngày `as_of` (mặc định: phiên bản mới nhất)."""
        ordered = sorted(self.versions, key=lambda v: v.effective_date)
        if as_of is None:
            return ordered[-1]
        eligible = [v for v in ordered if v.effective_date <= as_of]
        return eligible[-1] if eligible else ordered[0]


# ------------------------------------------------------------- mục đích ----

class PurposeProcedure(StrictModel):
    code: str
    include_when: Expr = True
    role: Literal["chinh", "phu", "thuong_khong_can"] = "chinh"
    why_vi: str


class PrepItem(StrictModel):
    id: str
    name: str
    note_vi: str
    source: Source
    needs_verification: bool = False


class Purpose(StrictModel):
    id: str
    kind: Literal["su_kien", "thu_tuc"] = Field(
        description="su_kien = mục đích đời sống (xin việc); thu_tuc = hỏi thẳng một thủ tục"
    )
    name: str
    description: str
    synonyms: list[str]
    procedures: list[PurposeProcedure]
    prep_items: list[PrepItem] = []
    question_ids: list[str] = []
    default_slots: dict[str, Any] = {}

    @property
    def procedure_ids(self) -> list[str]:
        return [p.code for p in self.procedures]


# -------------------------------------------------------------- câu hỏi ----

class AnswerOption(StrictModel):
    value: str
    label_vi: str


class ClarifyQuestion(StrictModel):
    id: str
    text_vi: str
    help_vi: str | None = None
    answer_type: Literal["yes_no", "choice"]
    options: list[AnswerOption]
    slot: str
    asked_if: Expr = True
    priority: int
    safe_default: str = Field(description="Giá trị dùng khi người dùng chọn 'Không biết'")
    unknown_note_vi: str
    source: Source

    @field_validator("options")
    @classmethod
    def _non_empty(cls, v: list[AnswerOption]) -> list[AnswerOption]:
        if len(v) < 2:
            raise ValueError("Câu hỏi cần ít nhất 2 lựa chọn")
        return v


# --------------------------------------------------------- thực địa/test ----

class FieldNote(StrictModel):
    id: str
    date: date
    place: str
    recorder: str
    content: str
    wait_minutes: int | None = None
    procedure_codes: list[str] = []
    needs_verification: bool = False


class Expected(StrictModel):
    intent_id: str | None = None
    procedures_required: list[str] = []
    procedures_skipped: list[str] = []
    procedures_blocked: list[str] = []
    docs_required: list[str] = []
    docs_not_required: list[str] = []
    fee_vnd: int | None = None
    notes_include: list[str] = []


class TestCase(StrictModel):
    __test__ = False  # pytest: không phải lớp test

    id: str
    description: str
    input_text: str | None = None
    purpose_id: str
    slots: dict[str, Any] = {}
    expected: Expected
    source: Source
    reviewed_by: str | None = None


# ------------------------------------------------------- mẫu giấy tờ ----

class TemplateField(StrictModel):
    item: int | None = Field(default=None, description="Số thứ tự mục in trên mẫu")
    label: str = Field(description="Nhãn in trên mẫu, nguyên văn")
    page: int = 1
    unique: bool = Field(default=False, description="Nhãn chỉ có ở mẫu này – dùng để phân biệt mẫu gần giống")


class TemplatePage(StrictModel):
    page: int
    image: str = Field(description="Ảnh trang mẫu chính thức (đường dẫn web công khai)")
    markers: list[str] = Field(description="Chuỗi bắt buộc xuất hiện để nhận ra đúng trang này")
    required: bool = Field(default=True, description="Người dùng phải chụp trang này mới kiểm tra đủ")
    content_vi: str = Field(default="", description="Trang này có những mục nào – hiển thị khi hướng dẫn chụp")


EntryKind = Literal[
    "text", "name_upper", "person_name", "date", "id_number", "phone", "email", "address", "number", "gender",
    "choice",
]


class FillEntry(StrictModel):
    """Một ô người dùng phải/có thể điền – dùng để kiểm tra đã điền chưa, đúng định dạng chưa.

    `anchor` là nhãn in trên mẫu (nguyên văn) đứng ngay trước chỗ điền. Ô đánh dấu (□) không đọc được
    bằng OCR nên để kind `choice` → chỉ nhắc Ông/Bà tự kiểm tra.
    """

    id: str
    item: int | None = None
    anchor: str
    page: int = 1
    kind: EntryKind = "text"
    required: bool = True
    allow_slash: bool = Field(default=False, description="Không có thông tin thì ghi “//” (theo ghi chú in trên mẫu)")
    group: str | None = Field(default=None, description="Nhóm ô: phải điền ít nhất một ô trong nhóm")
    printed: list[str] = Field(default=[], description="Chữ in sẵn nằm trong vùng điền (vd “tháng”, “năm”)")
    need_doc_type: bool = Field(default=False, description="Phải ghi rõ loại giấy tờ (CCCD/Hộ chiếu…)")
    min_age: int | None = None
    filled_by: Literal["nguoi_khai", "co_so"] = "nguoi_khai"
    hint_vi: str = ""


class PortalLink(StrictModel):
    """Trang thủ tục trên Cổng Dịch vụ công để người dùng tự đối chiếu."""

    code: str
    name: str
    url: str
    checked_date: date
    needs_verification: bool = False
    note: str | None = None


class ObsoleteRule(StrictModel):
    pattern: str = Field(description="Biểu thức chính quy trên văn bản OCR đã bỏ dấu, chữ thường")
    message_vi: str
    source: Source


class RelatedForm(StrictModel):
    """Một biểu mẫu khác trong cùng danh mục ban hành – để gọi đúng tên khi người dùng chụp nhầm."""

    form_code: str
    name: str


class ImageQuality(StrictModel):
    min_short_side_px: int = 900
    min_sharpness: float = 40.0
    max_glare_ratio: float = 0.02
    min_brightness: float = 70.0
    max_brightness: float = 245.0


class DocTemplate(StrictModel):
    """Mẫu giấy tờ ban hành kèm văn bản quy phạm pháp luật – chuẩn để đối chiếu ảnh người dùng chụp.

    Chỉ đối chiếu HÌNH THỨC (đúng mẫu, đúng phiên bản, đủ các mục in sẵn, ảnh đạt chất lượng).
    Không xác nhận nội dung kê khai hay tính hợp pháp của giấy tờ.
    """

    id: str
    name: str
    form_code: str = Field(description="Ký hiệu mẫu in trên giấy, vd 02/2026/LLTP")
    title: str = Field(description="Tiêu đề in trên mẫu, nguyên văn")
    when_used_vi: str
    applies_to_docs: list[str] = Field(description="Document.id dùng mẫu này")
    procedure_codes: list[str]
    effective_date: date
    source: Source
    auto_check: bool = Field(
        default=True, description="False: chưa có văn bản gốc để đối chiếu tự động – chỉ hiển thị hướng dẫn, đường dẫn"
    )
    code_printed: bool = Field(default=True, description="Ký hiệu “Mẫu số …” có in trên giấy thật hay không")
    pages: list[TemplatePage] = []
    fields: list[TemplateField] = []
    entries: list[FillEntry] = Field(default=[], description="Các ô cần điền – kiểm tra bỏ sót, sai định dạng")
    self_check_vi: list[str] = Field(default=[], description="Việc OCR không kiểm tra được (chữ ký, dấu, ô đánh dấu)")
    portal_links: list[PortalLink] = []
    obsolete_rules: list[ObsoleteRule] = []
    exclude_markers: list[str] = Field(
        default=[], description="Cụm từ mà nếu có trên ảnh thì KHÔNG phải mẫu này (vd tiêu đề mẫu gần giống)"
    )
    related_forms: list[RelatedForm] = Field(
        default=[], description="Các mẫu khác cùng danh mục ban hành (ký hiệu + tên), nguyên văn"
    )
    fill_notes_vi: list[str] = Field(default=[], description="Ghi chú cách điền in ở cuối mẫu")
    quality: ImageQuality = ImageQuality()
    needs_verification: bool = False
    note_vi: str | None = None

    @model_validator(mode="after")
    def _auto_check_needs_pages(self) -> DocTemplate:
        if self.auto_check and (not self.pages or not self.fields):
            raise ValueError(f"Mẫu {self.id}: auto_check cần pages và fields")
        return self


# ---------------------------------------------------------- từ điển NLU ----

class SlotPattern(StrictModel):
    slot: str
    value: Any
    patterns: list[str]
    note: str | None = None


class Lexicon(StrictModel):
    slot_patterns: list[SlotPattern]
    numeric_patterns: dict[str, list[str]] = {}
    procedure_slot_hints: dict[str, dict[str, Any]] = {}
    stopwords: list[str] = []


class Manifest(StrictModel):
    data_version: str
    data_checked_date: date
    disclaimer_template: str
    max_questions: int = 5
    intent: dict[str, Any] = {}


ALL_MODELS: list[type[BaseModel]] = [
    Purpose,
    PurposeProcedure,
    PrepItem,
    Procedure,
    ProcedureVersion,
    Document,
    PhotoGuide,
    Rule,
    Fee,
    CounterStep,
    Note,
    RawComponent,
    LegalRef,
    Source,
    ClarifyQuestion,
    AnswerOption,
    FieldNote,
    TestCase,
    Expected,
    DocTemplate,
    TemplatePage,
    TemplateField,
    FillEntry,
    PortalLink,
    ObsoleteRule,
    RelatedForm,
    ImageQuality,
]
