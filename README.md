# Trợ lý chuẩn bị hồ sơ dịch vụ công theo mục đích

Nhóm AE ba miền · HUIT SSIIC 2026 + HUIT Data Science Challenge 2026 · GVHD: Thầy Bùi Tiến Đức

## Bài toán
Người dân không biết tên thủ tục, không biết có cần làm không, và đến quầy UBND thì không biết thao tác
trên điện thoại. Trên Cổng DVC Quốc gia (kiểm tra 03.12.2026): gõ “sao y”, “photo công chứng”,
“xin lại giấy khai sinh” → **0 kết quả**; “công chứng bằng” → thủ tục **chào bán trái phiếu**.

## Sản phẩm
Nói mục đích bằng lời thường → trả lời tối đa 5 câu Có/Không → nhận **kế hoạch**: thủ tục cần làm và
**không cần làm** (kèm căn cứ), checklist giấy tờ, các bước tại quầy (quét QR, đăng nhập VNeID, chụp
gì), phí dự kiến, nguồn cho mọi dòng. Nút Nghe đọc nội dung · In phiếu A4 · Gửi cho người thân.

**Đối chiếu giấy tờ với mẫu chính thức** (`/doi-chieu`): người dùng chụp tờ khai, trình duyệt kiểm tra chất
lượng ảnh (độ phân giải, độ nét, lóa, độ sáng), đọc chữ (tesseract.js) và so với mẫu ban hành kèm văn bản
pháp luật – đúng mẫu chưa, có phải mẫu cũ đã hết hiệu lực không, đọc được đủ các mục in sẵn chưa. **Ảnh
không rời khỏi thiết bị.** Chỉ đối chiếu hình thức, không kiểm tra nội dung kê khai, không xác nhận giấy tờ
hợp lệ. Hiện có 2 mẫu đã đối chiếu văn bản gốc: Mẫu số 02/2026/LLTP và 03/2026/LLTP (Thông tư
101/2026/TT-BCA).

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

## Kết quả hiện tại (05.12.2026 – số liệu sơ bộ, xem giới hạn trong [research/data_card.md](research/data_card.md))
| Chỉ số | Giá trị |
|---|---|
| Golden test (bộ luật) | **33/33 PASS** |
| Chọn đúng mục đích trên các từ khóa đã thử trên Cổng (n=19) | Cổng DVC **5/19** · Trợ lý **18/19** |
| Từ khóa dân gian cho 0 kết quả trên Cổng (n=11) | **82%** (9/11) |
| RQ1-B: tìm đúng thủ tục trong kho 12.361 thủ tục, Hit@5 (n=32) | khớp nguyên cụm **0,03** (97% ra 0 kết quả) · BM25 **0,50** · e5-small 0,22 · + từ điển 0,66 (cận trên) |
| RQ3-B: chất lượng kho 12.361 thủ tục (Cổng cũ) | phí bỏ trống **54,6%** · không ghi yêu cầu/điều kiện 20,7% · thành phần hồ sơ có nhánh “trường hợp” 35,0% |
| Tỷ lệ bỏ sót giấy tờ bắt buộc: bộ luật + hỏi làm rõ / bỏ hỏi làm rõ / không có bộ luật | **0%** / 21% / 43% |
| Tỷ lệ yêu cầu thừa giấy tờ: bộ luật / không có bộ luật | **0%** / 50% |

## Khai báo công cụ AI đã sử dụng (theo thể lệ)
| Công cụ | Dùng cho | Phạm vi |
|---|---|---|
| Claude Code (Anthropic) | Sinh mã nguồn MVP, schema, dữ liệu seed nháp, tài liệu Mermaid, mã thực nghiệm | Toàn bộ repo; nhóm rà soát và chịu trách nhiệm nội dung |
| Claude (Anthropic) – tùy chọn khi `LLM_PROVIDER=anthropic` | Chỉ phân loại câu hỏi → `{intent_id, slots}` | Mặc định **tắt**; không dùng trong số liệu báo cáo |
| intfloat/multilingual-e5-base (sentence-transformers) | Baseline embedding RQ1 | Chạy cục bộ |
| intfloat/multilingual-e5-small (sentence-transformers) | Tìm theo nghĩa trong RQ1-B (kho 12.361 thủ tục) | Chạy cục bộ |

Dữ liệu seed do AI soạn nháp **phải được duyệt chéo** với văn bản gốc: mọi mục chưa chắc có
`needs_verification: true` (72 mục, liệt kê bằng `python -m engine.validate data/ --list`).

## Giới hạn
- Phạm vi bản đầu: gói “Hồ sơ xin việc / nhập học” (5 thủ tục), không bao phủ 7.085 thủ tục.
- Bước tại quầy lấy từ 1 phường (Đông Hòa, TP.HCM) – nơi khác có thể khác.
- Mã TTHC của Phiếu LLTP (3.000333) và Xác nhận cư trú (1.010041) đọc trên Cổng 03.12.2026; `qr_url` mới có cho
  2.000815 và 2.000884 tại Phường Đông Hòa (quét từ mã QR tại quầy) – phường khác cần quét/ghi thêm.
- Không nộp hồ sơ thay, không đăng nhập hộ, không lưu số căn cước hay ảnh giấy tờ.
- Đối chiếu mẫu mới có 2 tờ khai LLTP. Các mẫu khác (tờ khai trích lục hộ tịch, CT01/CT07, giấy khai sinh,
  căn cước, bằng tốt nghiệp) chưa tải được văn bản gốc tự động (vbpl.vn không trả nội dung) – nhóm cần tải tay
  rồi nhập vào `data/templates/`. Lần đầu dùng cần mạng để tải bộ nhận dạng chữ tiếng Việt (~10–20 MB).

> Thông tin để tham khảo, cập nhật ngày 03/12/2026; quy định có thể khác theo nơi nộp – vui lòng xác
> nhận với cơ quan tiếp nhận.
