# Lịch sử kiểm thử độ ổn định – đối chiếu giấy tờ (06.12.2026)

Mỗi bộ 50 ảnh mô phỏng chụp điện thoại, chạy quy trình thật trên trình duyệt (chất lượng ảnh → OCR → đối chiếu).
Bộ chính: seed 42 (`data/.cache/doc_bench`). Bộ giữ lại: seed 2027, tham số chụp xáo ngẫu nhiên
(`--held-out`, `data/.cache/doc_bench_heldout`) – tạo SAU khi sửa lỗi lần 1, không dùng để chỉnh mã trước lần chạy đầu.

| Lần | Bộ | Đạt | Báo nhầm “Đúng mẫu” (nguy hiểm) | Báo nhầm “sai mẫu” cho giấy đúng | Ghi chú |
|---|---|---|---|---|---|
| 1 | Chính | 45/50 | **3/22** (D06, D07, F06) | 0/28 | Xem `doc_bench_lan1.md`; 2 ca mờ không gắn cờ |
| 2 | Chính | 50/50 | 0/22 | 0/28 | Sau sửa: số thứ tự mục, danh mục 13 mẫu, cụm loại trừ, ngưỡng độ nét hiệu chỉnh riêng |
| 3 | Giữ lại | 47/50 | 0/22 | **1/28** (B05) + C03 gọi nhầm “mẫu 03” | A10 yêu cầu chụp lại |
| 4 | Chính | 50/50 | 0/22 | 0/28 | Sau sửa: chỉ gọi “mẫu khác” khi trang đó được nhận ra chắc chắn |
| 5 | Giữ lại | 49/50 | 0/22 | 0/28 | Còn A10 (giấy chiếm ~60% khung hình → chỉ đọc 9/18 mục → yêu cầu chụp lại) |

Lưu ý trung thực: sau lần 3, bộ giữ lại cũng đã được dùng để phát hiện lỗi, nên lần 5 không còn “giữ lại”
hoàn toàn. Đánh giá độc lập tiếp theo cần ảnh chụp THẬT bằng điện thoại (nhiều máy, nhiều người chụp).

Hạn chế còn lại:
- Tờ giấy nhỏ trong khung hình (A10): chữ quá nhỏ để OCR; hệ thống yêu cầu chụp lại (an toàn, nhưng hơi khắt khe).
  Hướng sửa: tự cắt vùng giấy trước khi OCR.
- 1 ảnh tốt bị gắn cờ “lóa” nhầm (A12, bộ giữ lại) khi giấy bị chiếu sáng mạnh đều.
- Ca “mẫu cũ” là giả lập (sửa ký hiệu trên mẫu mới) – chưa có bản gốc mẫu cũ.
