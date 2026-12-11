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

## Lần chạy 11.12.2026 – xóa chấm dẫn trước OCR, kiểm tra nội dung điền, nhiều ảnh/giấy tờ

Thay đổi: (1) `web/lib/leaders.ts` xóa dòng chấm dẫn/kẻ ngang trước khi OCR (tesseract đọc chấm dẫn thành chữ rác
"nnnennen sen nen" và nuốt mất dòng nhãn, vd mục 13 "Họ tên mẹ"); (2) chuẩn hóa "⁄" (gạch phân số) thành "/";
(3) quy tắc mẫu cũ chịu lỗi OCR "TT-LITP", "03⁄2013-TT-LLTP"; (4) giao diện nhận nhiều ảnh cho một giấy tờ.

| Bộ | Trước | Sau |
|---|---|---|
| Bộ chính (50 ảnh) | 50/50 | 50/50 |
| Bộ giữ lại (50 ảnh) | 49/50 | **50/50** |
| Báo nhầm “Đúng mẫu” (cả 2 bộ) | 0/44 | 0/44 |

Lỗi phát hiện giữa chừng: lần chạy đầu sau khi thêm bước xóa chấm dẫn, bộ giữ lại có **2 ca mẫu cũ bị báo nhầm
“Đúng mẫu”** (E01, E03) do OCR đọc "/" thành "⁄" và "LLTP" thành "LITP" → đã sửa (2), (3) và thêm kiểm thử hồi quy.

Bộ mới: kiểm tra nội dung điền – `fill_bench_summary.md` (18/18 ca, 111/111 ô, 0/35 ô lỗi bị cho qua).
