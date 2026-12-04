# Trợ lý chuẩn bị hồ sơ dịch vụ công theo mục đích

Nhóm AE ba miền · HUIT SSIIC 2026 + HUIT Data Science Challenge 2026 · GVHD: Thầy Bùi Tiến Đức

## Bài toán
Người dân không biết tên thủ tục, không biết có cần làm không, và đến quầy UBND thì không biết thao tác
trên điện thoại. Trên Cổng DVC Quốc gia (kiểm tra 03.12.2026): gõ “sao y”, “photo công chứng”,
“xin lại giấy khai sinh” → **0 kết quả**; “công chứng bằng” → thủ tục **chào bán trái phiếu**.

## Sản phẩm
Nói mục đích bằng lời thường → trả lời tối đa 5 câu Có/Không → nhận **kế hoạch**: thủ tục cần làm và
**không cần làm** (kèm căn cứ), checklist giấy tờ, các bước tại quầy (quét QR, đăng nhập VNeID, chụp
gì), phí dự kiến, nguồn cho mọi dòng. Nút 🔊 Đọc to · 🖨 In phiếu A4 · 📤 Gửi cho con cháu.

## Kiến trúc (chi tiết: [docs/architecture.md](docs/architecture.md))
- **AI chỉ dùng để hiểu câu hỏi** (synonyms → BM25 → embedding e5 → LLM tùy chọn, đầu ra đã validate).
- Thủ tục, giấy tờ, phí, bước tại quầy sinh **100% từ bộ luật tất định** đọc `/data` (YAML có phiên bản).
- Chạy được không cần LLM, không cần mạng (`DEMO_OFFLINE=1`).

| Thư mục | Nội dung |
|---|---|
| [data/](data/) | Kho tri thức YAML: thủ tục, mục đích, câu hỏi, từ điển dân gian, ghi chú thực địa, 33 tình huống kiểm thử |
| [engine/](engine/) | Python thuần: schema, validator, rule engine, hiểu câu hỏi, golden test |
| [api/](api/) | FastAPI: `/intent`, `/plan`, `/procedures`, `/eval/run`, `/admin/*` |
| [web/](web/) | Next.js 14 PWA cho mọi lứa tuổi, Playwright smoke test |
| [research/](research/) | Thực nghiệm DSC (RQ1–RQ3), kết quả, biểu đồ, data card |
| [docs/](docs/) | BPMN as-is/to-be, use case, ERD (tự sinh), kiến trúc, luồng cập nhật dữ liệu, deploy, kịch bản demo |

## Chạy
Cần Python ≥ 3.11, Node ≥ 20, GNU make.
```bash
make setup          # venv + pip + npm install
make test           # validate dữ liệu + pytest (60 test, gồm 33 golden case)
make dev            # API :8000 (/docs) + web :3000
make eval           # thực nghiệm DSC → research/results, research/figures (cần make setup-research)
cd web && npx playwright install chromium && npm run test:e2e   # smoke test giao diện
docker compose up --build                                       # hoặc chạy bằng Docker
```
Trang quản trị `/admin` cần biến môi trường `ADMIN_PASSWORD` cho API.

## Kết quả hiện tại (04.12.2026 – số liệu sơ bộ, xem giới hạn trong [research/data_card.md](research/data_card.md))
| Chỉ số | Giá trị |
|---|---|
| Golden test (bộ luật) | **33/33 PASS** |
| Chọn đúng mục đích trên các từ khóa đã thử trên Cổng (n=7) | Cổng DVC **2/7** · Trợ lý **6/7** |
| Từ khóa dân gian cho 0 kết quả trên Cổng (n=5) | **80%** |
| Tỷ lệ bỏ sót giấy tờ bắt buộc: bộ luật + hỏi làm rõ / bỏ hỏi làm rõ / không có bộ luật | **0%** / 21% / 43% |
| Tỷ lệ yêu cầu thừa giấy tờ: bộ luật / không có bộ luật | **0%** / 50% |

## Khai báo công cụ AI đã sử dụng (theo thể lệ)
| Công cụ | Dùng cho | Phạm vi |
|---|---|---|
| Claude Code (Anthropic) | Sinh mã nguồn MVP, schema, dữ liệu seed nháp, tài liệu Mermaid, mã thực nghiệm | Toàn bộ repo; nhóm rà soát và chịu trách nhiệm nội dung |
| Claude (Anthropic) – tùy chọn khi `LLM_PROVIDER=anthropic` | Chỉ phân loại câu hỏi → `{intent_id, slots}` | Mặc định **tắt**; không dùng trong số liệu báo cáo |
| intfloat/multilingual-e5-base (sentence-transformers) | Baseline embedding RQ1 | Chạy cục bộ |

Dữ liệu seed do AI soạn nháp **phải được duyệt chéo** với văn bản gốc: mọi mục chưa chắc có
`needs_verification: true` (72 mục, liệt kê bằng `python -m engine.validate data/ --list`).

## Giới hạn
- Phạm vi bản đầu: gói “Hồ sơ xin việc / nhập học” (5 thủ tục), không bao phủ 7.085 thủ tục.
- Bước tại quầy lấy từ 1 phường (Đông Hòa, TP.HCM) – nơi khác có thể khác.
- Mã TTHC của Phiếu LLTP và Xác nhận cư trú chưa xác minh; `qr_url` chưa có (nhóm điền URL thật).
- Không nộp hồ sơ thay, không đăng nhập hộ, không lưu số căn cước hay ảnh giấy tờ.

> Thông tin để tham khảo, cập nhật ngày 03/12/2026; quy định có thể khác theo nơi nộp – vui lòng xác
> nhận với cơ quan tiếp nhận.
