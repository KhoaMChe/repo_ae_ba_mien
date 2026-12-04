# /engine – lõi tất định (Python ≥ 3.11, không I/O mạng)

| Module | Vai trò |
|---|---|
| `schema.py` | Pydantic v2: Purpose, Procedure, ProcedureVersion, Document, Rule, ClarifyQuestion, CounterStep, FieldNote, TestCase… |
| `loader.py` | Đọc YAML → `DataBundle` (cache theo content hash) |
| `repository.py` | `YamlRepository` / `SqliteRepository` (`python -m engine.repository build`) |
| `validate.py` | `python -m engine.validate data/` – schema, nguồn, tham chiếu, biểu thức |
| `logic.py` | JSON-logic an toàn (không `eval`) |
| `intent.py` | **Vùng AI duy nhất**: synonyms → BM25 → embedding (bật `INTENT_EMBEDDING=1`) → LLM tùy chọn; trích slot bằng lexicon |
| `llm.py` | LLM tùy chọn (`LLM_PROVIDER=anthropic`), trả JSON theo schema cố định, validate lại |
| `clarify.py` | Chỉ hỏi câu làm đổi `Plan.signature()`; “Không biết” → `safe_default` |
| `rules.py` | `evaluate(bundle, purpose, slots) → Plan` có trace `rule_ids` |
| `golden.py` | `python -m engine.golden` – bảng PASS/FAIL + diff |
| `share.py` | Văn bản ≤ 1.000 ký tự để gửi Zalo |
| `tools/gen_erd.py` | Sinh `docs/erd.md` |

Hiệu ứng rule: `require_doc`, `skip_doc`, `skip_procedure`, `require_procedure` (kéo theo thủ tục khác),
`block_procedure` (không làm được), `add_note`, `set_fee`. Ưu tiên trạng thái:
blocked > bị thủ tục khác kéo theo > skipped > required.
