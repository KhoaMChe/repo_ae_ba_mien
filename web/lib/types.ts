// Khớp với engine/rules.py (Plan) và api/main.py.

export interface Source {
  type: "tthc" | "van_ban" | "thuc_dia" | "cong_dvc" | "nhom_de_xuat";
  ref: string;
  url: string | null;
  checked_date: string;
  needs_verification: boolean;
  note: string | null;
}

export interface ProcedureOutcome {
  code: string;
  official_code: string | null;
  official_name: string;
  folk_name: string | null;
  display_name: string;
  status: "required" | "skipped" | "blocked";
  role: string;
  reason_vi: string;
  source: Source;
  rule_ids: string[];
  required_by: string[];
  source_url: string | null;
  qr_url: string | null;
  online_mode: string;
  data_conflict: boolean;
  version: string;
  checked_date: string;
  processing_time: string;
  legal_basis: string[];
  needs_verification: boolean;
}

export interface PhotoGuide {
  sides: string[];
  tips_vi: string[];
  sample_good: string | null;
  sample_bad: string | null;
}

export interface ChecklistItem {
  doc_id: string;
  procedure_code: string;
  name: string;
  kind: "nop" | "xuat_trinh";
  originals: number;
  copies: number;
  original_or_copy: string;
  vneid_replaceable: boolean;
  photo_guide: PhotoGuide | null;
  note_vi: string | null;
  source: Source;
  rule_ids: string[];
  needs_verification: boolean;
}

export interface StepItem {
  procedure_code: string;
  procedure_name: string;
  order: number;
  text_vi: string;
  image: string | null;
  source: Source;
  field_note_id: string | null;
  needs_verification: boolean;
}

export interface FeeItem {
  procedure_code: string;
  fee_id: string;
  label_vi: string;
  amount_vnd: number | null;
  basis_vi: string;
  source: Source;
  needs_verification: boolean;
}

export interface NoteItem {
  id: string;
  procedure_code: string | null;
  text_vi: string;
  source: Source;
  needs_verification: boolean;
}

export interface Plan {
  purpose_id: string;
  purpose_name: string;
  procedures_required: ProcedureOutcome[];
  procedures_skipped: ProcedureOutcome[];
  procedures_blocked: ProcedureOutcome[];
  checklist: ChecklistItem[];
  docs_not_required: { doc_id: string; procedure_code: string; name: string; reason_vi: string; source: Source }[];
  counter_steps: StepItem[];
  fees_estimate: { items: FeeItem[]; total_vnd: number; has_unknown: boolean; assumptions_vi: string };
  notes: NoteItem[];
  prep_items: { id: string; name: string; note_vi: string; source: Source; needs_verification: boolean }[];
  slots_used: Record<string, string | number | null>;
  disclaimer: string;
  data_version: string;
  data_checked_date: string;
  needs_verification_count: number;
}

export interface Question {
  id: string;
  slot: string;
  text_vi: string;
  help_vi: string | null;
  answer_type: "yes_no" | "choice";
  options: { value: string; label_vi: string }[];
  allow_unknown: boolean;
}

export interface Progress {
  step: number;
  total: number;
}

export interface IntentResult {
  intent_id: string | null;
  purpose_name?: string;
  confidence: number;
  method: string;
  candidates: { intent_id: string; score: number }[];
  slots: Record<string, string | number>;
  question: Question | null;
  progress: Progress | null;
}

export type PlanResponse =
  | { type: "question"; question: Question; progress: Progress }
  | { type: "plan"; plan_id: string; plan: Plan };

export interface PurposeInfo {
  id: string;
  kind: string;
  name: string;
  description: string;
}
