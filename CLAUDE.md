# CLAUDE.md – Bối cảnh dự án "Trợ lý chuẩn bị hồ sơ dịch vụ công theo mục đích"

Nhóm AE ba miền · HUIT SSIIC 2026 + HUIT DSC 2026. Tài liệu gốc: `Tong_quan_de_tai_AE_ba_mien.docx`.

## 1. Bài toán
Người dân không biết tên thủ tục hành chính (TTHC), không biết có cần làm không, và đến quầy
UBND phường thì không biết thao tác trên điện thoại. Bằng chứng (Cổng DVCQG, 03.12.2026):
"sao y" → 0 kết quả; "photo công chứng" → 0; "xin lại giấy khai sinh" → 0; "công chứng bằng"
→ 1 kết quả SAI (trái phiếu). QR tại quầy → trang thủ tục → "Nộp trực tuyến" → đăng nhập
định danh điện tử → điền tờ khai, tải ảnh, nhưng KHÔNG hướng dẫn tải gì. Dữ liệu công khai
chưa sạch (2.000635: >20 dòng thành phần hồ sơ, cờ bắt buộc = false, thời gian "Không có thông tin").

## 2. Sản phẩm
PWA: người dùng nói mục đích → hỏi 3–5 câu có/không → KẾ HOẠCH: thủ tục cần/không cần (lý do
+ căn cứ), checklist giấy tờ, bước tại quầy, phí dự kiến, nguồn cho MỌI dòng, nút Đọc to / In
A4 / Gửi cho con cháu. Câu lưu ý bắt buộc cuối mọi kết quả (lấy từ `data/manifest.yaml`).

## 3. Nguyên tắc kiến trúc BẤT DI BẤT DỊCH
- Chỉ bước "hiểu câu hỏi" được dùng AI. Thủ tục, giấy tờ, phí, bước tại quầy sinh 100% từ bộ
  luật tất định đọc từ `/data` (YAML có phiên bản). Cùng đầu vào → cùng đầu ra.
- LLM (nếu bật qua `LLM_PROVIDER`) chỉ trả JSON `{intent_id, slots}`; validate; sai → fallback.
- Chạy được không cần LLM (synonyms + BM25 + embedding tùy chọn).
- Mọi item đầu ra có `source`. Item không có nguồn → test fail.
- Không lưu dữ liệu cá nhân; không nộp hộ; không scrape trang cần đăng nhập.
- Ảnh giấy tờ người dùng chụp CHỈ xử lý trên trình duyệt (`web/lib/docCheck.ts`, `fillCheck.ts`, `docReport.ts`,
  `ocr.ts`), không gửi về API, không lưu. Một giấy tờ = nhiều ảnh (nhiều trang/mặt), OCR xong mới kết luận.
  Chỉ kiểm tra HÌNH THỨC so với mẫu trong `data/templates/` (nguyên văn văn bản gốc): đúng mẫu, đủ trang, ô bắt
  buộc đã điền, đúng định dạng (ngày, số giấy tờ, in hoa…), điền nhầm ô. Yêu cầu điền chỉ lấy từ ghi chú in trên
  mẫu (`entries`). Không xác minh nội dung đúng sự thật, không kết luận giấy tờ "hợp lệ". Mẫu chưa có văn bản gốc
  → `auto_check: false`, chỉ hiện đường dẫn vpcp.dichvucong.gov.vn để tự đối chiếu, KHÔNG chép nhãn từ trang thứ cấp.

## 4. Stack
`/data` YAML · `/engine` Python ≥3.11 thuần · `/api` FastAPI · `/web` Next.js 14 + TS + Tailwind
(PWA) · `/research` thực nghiệm DSC · `/docs` Mermaid. Lệnh: `make setup|test|dev|eval`.

## 5. Quy ước làm việc
- Mọi số liệu/quy định lấy từ `/data`, không hard-code trong UI/engine.
- Thiếu thông tin pháp lý → `needs_verification: true` + ghi chú, KHÔNG tự bịa.
- Hiển thị tiếng Việt có dấu; tên biến/hàm tiếng Anh; type hint / TS strict.
- Thiết kế mọi lứa tuổi: chữ ≥18px, tiêu đề ≥24px, nút ≥48px, một việc mỗi màn hình, 360px.

## 6. Hiệu chỉnh nghiệp vụ đã áp dụng so với prompt gốc (nhóm cần duyệt chéo)
1. **Chứng thực bản sao (2.000815) không bắt buộc mang căn cước theo NĐ 23/2015 (Điều 18)** –
   nhưng luồng QR tại quầy cần đăng nhập VNeID mức 2 → đưa "tài khoản định danh" vào checklist
   với nguồn *thực địa*, không phải nguồn *văn bản*.
2. **Bản chính hỏng / mất (bằng cấp)** → không chứng thực được (Điều 22) → gợi ý *cấp bản sao
   từ sổ gốc* tại nơi cấp bằng (NĐ 23/2015, Chương II) thay vì chỉ "xin cấp lại bản chính".
3. **Giấy khai sinh cho hồ sơ xin việc**: nếu còn bản chính → chỉ cần sao y (2.000815), không
   cần 2.000635. Nếu mất → 2.000635.
4. **Gửi bưu điện (2.000635)** phải kèm bản sao có chứng thực giấy tờ phải xuất trình → kéo theo
   2.000815 (chuỗi thủ tục).
5. **Nhờ người không phải người thân** → văn bản ủy quyền phải chứng thực → kéo theo 2.000884.
6. **"Xác nhận sơ yếu lý lịch"** (cách gọi dân gian) thực chất là *chứng thực chữ ký* (2.000884);
   UBND không xác nhận nội dung → thêm folk name + ghi chú.
7. Phí: chứng thực bản sao theo TT 226/2016/TT-BTC; chứng thực chữ ký 10.000đ/trường hợp;
   trích lục 8.000đ/bản theo TT 281/2016/TT-BTC – đều để `needs_verification` vì có thể đã sửa.
8. LLTP, CT07: giữ id nội bộ `LLTP`, `CT07`; `official_code` đã điền theo Cổng (03.12.2026): LLTP = 3.000333,
   CT07 = 1.010041. `qr_url` chỉ có cho 2.000815, 2.000884 tại Phường Đông Hòa.
9. **5 giấy tờ đối chiếu ảnh** (`data/templates/`): Tờ khai LLTP Mẫu 02, 03/2026/LLTP (TT 101/2026/TT-BCA);
   Giấy khám sức khỏe Mẫu số 03 PL XXIV (TT 25/2026/TT-BYT, số hiệu đọc từ tên tệp – `needs_verification`);
   Tờ khai cấp bản sao trích lục hộ tịch (TT 04/2024/TT-BTP) và CT01 (TT 116/2026/TT-BCA) CHƯA có văn bản gốc →
   `auto_check: false`. Đường dẫn vpcp dựng theo `?ma_thu_tuc=<mã>` – nhóm cần bấm thử (`needs_verification`).
