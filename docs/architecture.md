# Kiến trúc

```mermaid
flowchart LR
  subgraph Client["📱 Web PWA (Next.js 14)"]
    UI[Trang chủ · Hỏi làm rõ · Kế hoạch · In A4 · Admin]
    TTS[Web Speech API<br/>đọc to vi-VN]
    SW[Service worker<br/>cache trang đã xem]
  end

  subgraph API["⚙️ FastAPI"]
    EP["/intent · /plan · /plan/{id}<br/>/share-text · /procedures · /eval/run · /admin/*"]
    STORE[(SQLite plans<br/>TTL 7 ngày, không dữ liệu cá nhân)]
  end

  subgraph ENGINE["🧠 engine (Python thuần)"]
    direction TB
    subgraph AI["Vùng ĐƯỢC dùng AI – chỉ hiểu câu hỏi"]
      NLU[intent.py<br/>synonyms → BM25 → embedding e5<br/>→ LLM tùy chọn trả JSON đã validate]
    end
    subgraph DET["Vùng TẤT ĐỊNH – không AI"]
      CL[clarify.py<br/>chỉ hỏi câu đổi kết quả]
      RE[rules.py<br/>JSON-logic an toàn + trace]
      VA[validate.py · golden.py]
    end
    NLU -- "intent_id + slots<br/>(chỉ giá trị liệt kê)" --> CL --> RE
  end

  subgraph DATA["🗂 /data (YAML có phiên bản, git = lịch sử)"]
    Y[procedures/*.yaml · purposes · questions<br/>lexicon · field_notes · testcases]
  end

  UI -- "/backend/* (rewrite cùng origin)" --> EP
  EP --> NLU
  EP --> RE
  EP --> STORE
  Y --> REPO[repository.py<br/>Yaml / Sqlite / (Postgres+pgvector sau này)] --> ENGINE
  LLM[(LLM API<br/>tắt mặc định)] -. "LLM_PROVIDER" .-> NLU
```

## Ranh giới “AI chỉ hiểu câu hỏi”

1. Đầu ra của vùng AI chỉ là `{intent_id ∈ danh sách mục đích, slots ∈ tập giá trị liệt kê}`.
   `engine/llm.py::validate_output` loại mọi intent/slot/giá trị lạ; API `_clean_answers` từ chối
   văn bản tự do (HTTP 422) → LLM **không thể** đưa tên giấy tờ, phí, căn cứ vào kế hoạch.
2. Tên giấy tờ, số bản, phí, bước tại quầy, căn cứ pháp lý chỉ đến từ `/data` qua `rules.py`.
3. Mọi item đầu ra có `source`; `golden.py::missing_sources` làm test FAIL nếu thiếu.
4. Chạy được hoàn toàn offline: `DEMO_OFFLINE=1` tắt LLM; synonyms + BM25 không cần mạng; vector
   embedding được cache trong `data/.cache`.

## Quyết định kỹ thuật

| Quyết định | Lý do | Phương án thay thế |
|---|---|---|
| YAML + git làm kho tri thức MVP | Duyệt chéo bằng diff/PR, lịch sử phiên bản miễn phí | PostgreSQL (repository layer đã tách) |
| JSON-logic tối giản, không `eval()` | An toàn, kiểm thử được, người không lập trình đọc được | DSL riêng |
| Rewrite `/backend/*` trong Next.js | Không cần CORS, service worker cache được API | Gọi thẳng API + CORS |
| Câu trả lời chỉ nhận giá trị liệt kê | Bảo đảm không lưu dữ liệu cá nhân | Lọc PII bằng regex (kém tin cậy) |
