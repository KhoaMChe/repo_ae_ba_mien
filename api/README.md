# /api – FastAPI

Chạy từ gốc repo: `make api` → http://localhost:8000/docs

| Endpoint | Mô tả |
|---|---|
| `POST /intent {text}` | Mục đích + slot trích từ câu + câu hỏi đầu tiên |
| `POST /plan {purpose_id, answers, asked}` | Câu hỏi tiếp theo hoặc Plan + `plan_id` |
| `GET /plan/{id}` · `GET /plan/{id}/share-text` | Xem lại (TTL 7 ngày) · văn bản ≤ 1.000 ký tự |
| `GET /procedures` · `GET /procedures/{code}` | Danh sách / chi tiết + lịch sử phiên bản |
| `GET /eval/run` | Chạy golden test, trả JSON |
| `GET /admin/summary` | Header `X-Admin-Password` – thủ tục, kết quả validate, mục cần xác minh |

Biến môi trường: `DATA_BACKEND=yaml|sqlite`, `PLAN_DB`, `ADMIN_PASSWORD`, `PUBLIC_WEB_URL`,
`CORS_ORIGINS`, `LLM_PROVIDER`, `DEMO_OFFLINE`.

Quyền riêng tư: `answers` chỉ nhận slot đã biết với giá trị liệt kê (văn bản tự do → 422); không lưu
câu người dùng gõ.
