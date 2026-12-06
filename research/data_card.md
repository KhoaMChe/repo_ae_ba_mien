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
| `data/templates/lltp.yaml` + `web/public/mau/*.png` | Thông tư 101/2026/TT-BCA (Phụ lục biểu mẫu LLTP), PDF trên bocongan.gov.vn | 05.12.2026 | `research/scripts/download_mau_chinh_thuc.py`; nhóm đọc bản quét, chép nguyên văn | Văn bản QPPL – không thuộc đối tượng bảo hộ quyền tác giả (Điều 15 Luật SHTT) |
| Kho 12.361 thủ tục (RQ1-B, RQ3-B) | HuggingFace `HungBB/egov-bot-data`, file `toan_bo_du_lieu_final.json` (bên thứ ba thu thập từ Cổng DVC cũ) | 03.12.2026 | `research/scripts/download_hf_egov.py` → `data/.cache/` (**không commit**) | **Không ghi giấy phép** → chỉ phân tích, không phát hành lại; **hỏi thầy trước khi đưa vào hồ sơ** |
| `research/data/rq1b_gold.csv` | 18 bản ghi của kho trên ứng với 5 thủ tục gói xin việc (mọi biến thể địa phương), khớp theo tên | 03.12.2026 | Lọc theo tên thủ tục chính thức, nhóm rà tay | Chỉ chứa tên + URL nguồn công khai |
| `research/data/rq1b_queries.csv` | 32 câu theo thủ tục + 4 câu theo mục đích, gán mã thủ tục | 03.12.2026 | Nhóm tự viết (khác người viết `queries.csv`) | Tự tạo |
| `research/data/cong/*.csv` | Cổng DVC Quốc gia: 37 CSDL đã kết nối để thay giấy tờ; Bộ chỉ số phục vụ 34 tỉnh (2026); 2 đường dẫn QR tại quầy Phường Đông Hòa | 03.12.2026 | Đọc trang công khai bằng trình duyệt, ghi tay; nhóm **không đăng nhập** | Thông tin công khai; ghi nguồn + ngày |

`portal_search_log.csv` đã gộp thêm 12 lần thử (tổng 19) từ nhật ký nhóm ghi ngày 03.12.2026; 11 từ khóa
mới được thêm vào `queries.csv` (Q48–Q58, split `test`, source `nhat_ky_cong`). “sao y căn cước” đã có sẵn
(Q17, dev) nên không thêm. Hai nhãn cần duyệt: Q49 “công chứng” (mơ hồ), Q57 “giấy ủy quyền”.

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

### RQ1-B (kho lớn) – chống rò rỉ
- Câu hỏi `rq1b_queries.csv` và nhãn đúng được viết **trước** khi chạy; không sửa sau khi xem kết quả.
- M5 dùng `folk_names` trong `data/procedures/*.yaml` (bộ luật của sản phẩm). Từ điển và câu hỏi đều do
  nhóm/AI viết → M5 là **cận trên lạc quan**. Alias trùng khít câu hỏi bị bỏ qua để giảm rò rỉ trực tiếp.
- M1–M4 không dùng từ điển → là phép so sánh công bằng giữa tìm theo từ khóa và tìm theo nghĩa.

## 3. Thống kê mô tả
- 5 thủ tục (3 mã đã kiểm tra trên Cổng, 2 mã nội bộ chưa xác minh), 6 mục đích, 10 câu hỏi làm rõ,
  33 tình huống kiểm thử, 47 truy vấn (44 có nhãn).
- 72 mục đang đánh dấu `needs_verification` (xem `python -m engine.validate --list`).

## 4. Giới hạn
- Chỉ 6 lớp mục đích → Recall@3 gần trần; chỉ số phân biệt phương pháp chủ yếu là Recall@1, MRR,
  tỷ lệ bỏ sót/thừa giấy tờ và so sánh với Cổng.
- Baseline Cổng chỉ có 7 từ khóa (n nhỏ) – cần ghi thêm cho mọi câu test.
- Kết quả chỉ áp dụng cho gói “Hồ sơ xin việc / nhập học”; ghi chú thực địa chỉ từ 1 phường.
