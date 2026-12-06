# Kiểm thử độ ổn định – lần 1 (trước khi sửa), 06.12.2026

45/50 đạt. Bảng tổng hợp lần 1 bị mất do lỗi của chính bộ test (Playwright khởi động lại worker sau ca
lỗi và xóa file kết quả) – số liệu dưới đây lấy từ log chạy.

| Ca | Mô tả | Mong đợi | Kết luận lần 1 | Nguyên nhân |
|---|---|---|---|---|
| D06 | Cần mẫu 02, chụp trang 2 mẫu 03 | mau_khac | **khop_mau** (nguy hiểm) | Trang 2 mẫu 02 chỉ có 1 mục + câu cam đoan chung mọi tờ khai |
| D07 | Cần mẫu 03, chụp trang 2 mẫu 02 | mau_khac | **khop_mau** (nguy hiểm) | Như trên; nhãn khớp mờ không xét số thứ tự mục |
| F06 | Tờ khai điện tử tương tác (mẫu 04) | không được khop_mau | **khop_mau** (nguy hiểm) | Ký hiệu 04/2026 lệch 1 chữ số với 02/2026 → bị coi là OCR đọc nhầm |
| B04 | Mẫu 02, mờ nặng σ=3,5 | gắn cờ độ nét | không gắn cờ | Ngưỡng độ nét 40 quá thấp (σ=3,5 đo được ≈ 55) |
| B09 | Mẫu 03, mờ nặng σ=3 | gắn cờ độ nét | không gắn cờ | Như trên (≈ 100) |

Sửa: so cả số thứ tự mục; ≥ 3 mục thuộc trang/mẫu khác thì không kết luận đúng mẫu; danh mục 13 biểu mẫu
của TT 101/2026 – ký hiệu trùng khít mẫu trong danh mục thì không coi là đọc nhầm; cụm loại trừ “ĐIỆN TỬ
TƯƠNG TÁC”; ngưỡng độ nét 300 hiệu chỉnh trên bộ ảnh riêng (data/.cache/doc_calib, seed 7).
