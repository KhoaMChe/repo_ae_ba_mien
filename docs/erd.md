# ERD – sinh tự động từ `engine/schema.py`

> Không sửa tay. Chạy `make docs-erd` sau khi đổi schema. Quan hệ lồng (YAML lồng nhau) sinh tự động; quan hệ tham chiếu theo id khai báo trong `engine/tools/gen_erd.py`.

```mermaid
erDiagram
  Purpose {
    str id PK
    enum kind
    str name
    str description
    list synonyms
    list question_ids
    json default_slots
  }
  PurposeProcedure {
    str code
    union include_when
    enum role
    str why_vi
  }
  PrepItem {
    str id PK
    str name
    str note_vi
    bool needs_verification
  }
  Procedure {
    str code PK
    str official_code
    str official_name
    list folk_names
    bool is_tthc
    str level
    str field
    str agency
    str source_url
    str qr_url
    enum online_mode
    bool data_conflict
    str data_conflict_note
    bool needs_verification
  }
  ProcedureVersion {
    str version
    date effective_date
    date checked_date
    str approved_by
    str changelog
    str processing_time
    str processing_time_note
    str raw_components_note
  }
  Document {
    str id PK
    str name
    enum kind
    int originals
    int copies
    bool vneid_replaceable
    bool default_required
    str note_vi
    bool needs_verification
  }
  PhotoGuide {
    list sides
    list tips_vi
    str sample_good
    str sample_bad
  }
  Rule {
    str id PK
    union when
    enum effect
    str target
    str reason_vi
    int priority
    bool needs_verification
  }
  Fee {
    str id PK
    str label_vi
    enum kind
    int amount
    int first_pages_rate
    int first_pages_count
    int next_pages_rate
    int cap_per_copy
    bool applies_by_default
    bool needs_verification
  }
  CounterStep {
    int order
    str text_vi
    str image
    union when
    str field_note_id
    bool needs_verification
  }
  Note {
    str id PK
    str text_vi
    bool needs_verification
  }
  RawComponent {
    int line_no
    str text
    int originals
    int copies
    bool mandatory_flag
  }
  LegalRef {
    str ref
    str url
    bool needs_verification
    str note
  }
  Source {
    enum type
    str ref
    str url
    date checked_date
    bool needs_verification
    str note
  }
  ClarifyQuestion {
    str id PK
    str text_vi
    str help_vi
    enum answer_type
    str slot
    union asked_if
    int priority
    str safe_default
    str unknown_note_vi
  }
  AnswerOption {
    str value
    str label_vi
  }
  FieldNote {
    str id PK
    date date
    str place
    str recorder
    str content
    int wait_minutes
    list procedure_codes
    bool needs_verification
  }
  TestCase {
    str id PK
    str description
    str input_text
    str purpose_id
    json slots
    str reviewed_by
  }
  Expected {
    str intent_id
    list procedures_required
    list procedures_skipped
    list procedures_blocked
    list docs_required
    list docs_not_required
    int fee_vnd
    list notes_include
  }
  DocTemplate {
    str id PK
    str name
    str form_code
    str title
    str when_used_vi
    list applies_to_docs
    list procedure_codes
    date effective_date
    list fill_notes_vi
    bool needs_verification
  }
  TemplatePage {
    int page
    str image
    list markers
  }
  TemplateField {
    int item
    str label
    int page
    bool unique
  }
  ObsoleteRule {
    str pattern
    str message_vi
  }
  ImageQuality {
    int min_short_side_px
    float min_sharpness
    float max_glare_ratio
    float min_brightness
    float max_brightness
  }
  ClarifyQuestion ||--o{ AnswerOption : "options"
  ClarifyQuestion ||--o| Source : "source"
  CounterStep ||--o| Source : "source"
  DocTemplate ||--o{ ObsoleteRule : "obsolete_rules"
  DocTemplate ||--o{ TemplateField : "fields"
  DocTemplate ||--o{ TemplatePage : "pages"
  DocTemplate ||--o| ImageQuality : "quality"
  DocTemplate ||--o| Source : "source"
  Document ||--o| PhotoGuide : "photo_guide"
  Document ||--o| Source : "source"
  Fee ||--o| Source : "source"
  Note ||--o| Source : "source"
  ObsoleteRule ||--o| Source : "source"
  PrepItem ||--o| Source : "source"
  Procedure ||--o{ OnlineModeObservation : "online_mode_observations"
  Procedure ||--o{ ProcedureVersion : "versions"
  ProcedureVersion ||--o{ CounterStep : "counter_steps"
  ProcedureVersion ||--o{ Document : "documents"
  ProcedureVersion ||--o{ Fee : "fees"
  ProcedureVersion ||--o{ LegalRef : "legal_basis"
  ProcedureVersion ||--o{ Note : "notes"
  ProcedureVersion ||--o{ RawComponent : "raw_components"
  ProcedureVersion ||--o{ Rule : "rules"
  Purpose ||--o{ PrepItem : "prep_items"
  Purpose ||--o{ PurposeProcedure : "procedures"
  Rule ||--o| Source : "source"
  TestCase ||--o| Expected : "expected"
  TestCase ||--o| Source : "source"
  Purpose }o--o{ Procedure : "procedures[].code"
  Purpose }o--o{ ClarifyQuestion : "question_ids"
  CounterStep }o--o| FieldNote : "field_note_id"
  Rule }o--o| Document : "target (doc)"
  Rule }o--o| Procedure : "target (thủ tục kéo theo)"
  TestCase }o--|| Purpose : "purpose_id"
```

