# Data card – bộ dữ liệu thực nghiệm DSC

## 1. Nguồn và quyền sử dụng

| Tệp | Nguồn | Ngày lấy | Cách thu | Quyền sử dụng |
|---|---|---|---|---|
| `data/procedures/*.yaml` | Trang chi tiết thủ tục công khai trên dichvucong.gov.vn; văn bản pháp luật (vbpl, thuvienphapluat) | 03.12.2026 | **Nhập tay có kiểm soát**, không scrape | Thông tin công khai; trích dẫn nguồn từng dòng |
| `research/data/portal_search_log.csv` | Ô tìm kiếm của Cổng DVC Quốc gia | 03.12.2026 | Nhóm gõ tay, ghi số kết quả + kết quả đầu (cần ảnh chụp màn hình minh chứng) | Quan sát của nhóm |
| `research/data/queries.csv` | Câu hỏi đời thường | 04.12.2026 | Q01–Q40: **AI soạn nháp** (annotator `AI_nhap`); Q41–Q47: từ khóa nhóm đã thử trên Cổng | Tự tạo |
| `data/testcases/testcases.yaml` | Phụ lục C tài liệu tổng quan + 23 tình huống bổ sung | 04.12.2026 | Viết tay từ văn bản; **chờ duyệt chéo** (`reviewed_by`) | Tự tạo |
| `research/data/components_labels.csv` | 22 dòng “thành phần hồ sơ” của 2.000635 | – | **Chưa có** – nhóm nhập nguyên văn rồi 2 người gán nhãn độc lập | Công khai |
| `research/data/llm_baseline.csv` | Câu trả lời của chatbot AI phổ thông | – | **Chưa có** – nhóm hỏi + chấm tay | Ghi rõ tên chatbot, ngày |

Không thu thập dữ liệu cá nhân. Không đăng nhập, không scrape trang cần đăng nhập. Chưa thu thập tự động
từ Cổng (chờ xác nhận điều khoản sử dụng – thể lệ DSC yêu cầu dữ liệu đúng giấy phép).

## 2. Chia tập và chống rò rỉ
- `split` cố định trong `queries.csv`: 12 dev / 32 test có nhãn + 3 ngoài phạm vi.
- Bảng đồng nghĩa (`data/purposes.yaml`, `folk_names`) được viết từ tài liệu tổng quan và tập dev,
  **trước** khi có kết quả test – NHƯNG cùng một người (AI) viết cả bảng đồng nghĩa lẫn câu test, nên
  vẫn có nguy cơ rò rỉ gián tiếp. Q41–Q47 (từ khóa thử trên Cổng) đã truyền cảm hứng cho bảng đồng nghĩa.
- **Một lần sửa sau khi xem lỗi test** (khai báo minh bạch): bỏ synonym “đi làm” của mục đích xin việc
  vì khớp nhầm “đi làm giấy tờ” (Q30). Kết quả trước khi sửa lưu tại
  `results/rq1_retrieval_v0_truoc_sua_synonym.csv`.
- **Việc nhóm PHẢI làm trước khi báo cáo chính thức**: thay tập test bằng câu thu từ khảo sát online
  (≥ 50 người, câu “Bạn sẽ gõ gì để tìm…”), gán nhãn 2 người, không sửa bảng đồng nghĩa sau khi xem.

## 3. Thống kê mô tả
- 5 thủ tục (3 mã đã kiểm tra trên Cổng, 2 mã nội bộ chưa xác minh), 6 mục đích, 10 câu hỏi làm rõ,
  33 tình huống kiểm thử, 47 truy vấn (44 có nhãn).
- 72 mục đang đánh dấu `needs_verification` (xem `python -m engine.validate --list`).

## 4. Giới hạn
- Chỉ 6 lớp mục đích → Recall@3 gần trần; chỉ số phân biệt phương pháp chủ yếu là Recall@1, MRR,
  tỷ lệ bỏ sót/thừa giấy tờ và so sánh với Cổng.
- Baseline Cổng chỉ có 7 từ khóa (n nhỏ) – cần ghi thêm cho mọi câu test.
- Kết quả chỉ áp dụng cho gói “Hồ sơ xin việc / nhập học”; ghi chú thực địa chỉ từ 1 phường.
