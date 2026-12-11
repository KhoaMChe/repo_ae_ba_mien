# Kiểm thử kiểm tra nội dung điền (ảnh tờ khai đã điền, nhiều trang)

18 ca chấm điểm (42 ảnh), sinh bằng `research/scripts/gen_fill_bench.py`: điền chữ đánh máy vào đúng trang mẫu chính thức
(TT 101/2026/TT-BCA bản quét; TT 25/2026/TT-BYT), chạy qua quy trình thật trên Chromium: thêm nhiều ảnh →
OCR tesseract.js (vie) → đối chiếu mẫu → kiểm tra từng ô (`web/lib/fillCheck.ts`).

| Chỉ số | Kết quả |
|---|---|
| **Ca đạt / tổng số ca** | **18/18** |
| Ô được chấm đúng trạng thái | 111/111 |
| Ô có lỗi cài sẵn bị báo nhầm là “đạt” (nguy hiểm nhất) | 0/35 |
| Ô điền đúng bị báo nhầm “cần sửa” | 0/73 |
| Ô điền đúng nhưng OCR đọc chưa rõ → “nên xem lại” | 5/73 |
| Thời gian mỗi ca (trung vị / lớn nhất) | 7s / 13s |

| Ca | Mô tả | Số ảnh | Kết luận mẫu | Thiếu trang | Mục cần sửa | Đạt | Ô sai trạng thái |
|---|---|---|---|---|---|---|---|
| F01 | Mẫu 02 điền đúng, đủ 2 trang | 2 | khop_mau | – | 0 | Đạt | – |
| F02 | Mẫu 02 điền đúng, chụp trang 2 trước | 2 | khop_mau | – | 0 | Đạt | – |
| F03 | Mẫu 02 chưa điền gì | 2 | khop_mau | – | 16 | Đạt | – |
| F04 | Mẫu 02 – lỗi hay gặp: chữ thường, thiếu ngày sinh, bỏ trống loại giấy tờ, số CMND 9 số, bỏ trống họ tên cha, điện thoại thiếu số | 2 | khop_mau | – | 4 | Đạt | – |
| F05 | Mẫu 02 – điền nhầm ô (ngày sinh vào ô nơi khai sinh, số điện thoại vào ô họ tên cha, dân tộc vào ô giới tính) | 2 | khop_mau | – | 3 | Đạt | – |
| F06 | Mẫu 02 – chỉ chụp trang 1 | 1 | khop_mau | 2 | 0 | Đạt | – |
| F07 | Mẫu 02 – bỏ trống cả nơi thường trú, tạm trú, nơi ở hiện nay | 2 | khop_mau | – | 1 | Đạt | – |
| F08 | Mẫu 02 – ngày sinh không có thật (31/02) | 2 | khop_mau | – | 1 | Đạt | – |
| F09 | Mẫu 03 điền đúng, đủ 2 trang | 2 | khop_mau | – | 0 | Đạt | – |
| F10 | Mẫu 03 – mục 8 chữ thường, bỏ trống mục 21 và số lượng phiếu | 2 | khop_mau | – | 3 | Đạt | – |
| F11 | Cần Mẫu 02 nhưng nộp Mẫu 03 đã điền | 2 | mau_khac | 1,2 | – | Đạt | – |
| F12 | Giấy khám sức khỏe điền đúng (trang 1, 2, 5) | 3 | khop_mau | – | 0 | Đạt | – |
| F13 | Giấy khám sức khỏe đủ 5 trang | 5 | khop_mau | – | 0 | Đạt | – |
| F14 | Giấy khám sức khỏe – người chưa đủ 18 tuổi dùng Mẫu 03 | 3 | khop_mau | – | 1 | Đạt | – |
| F15 | Giấy khám sức khỏe – cơ sở chưa ghi kết luận | 3 | khop_mau | – | 2 | Đạt | – |
| F16 | Giấy khám sức khỏe – thiếu trang kết luận | 2 | khop_mau | 5 | 0 | Đạt | – |
| F17 | Giấy khám sức khỏe – bỏ trống họ tên, lý do khám; số định danh thiếu chữ số | 3 | khop_mau | – | 3 | Đạt | – |
| F18 | Cần giấy khám sức khỏe nhưng chụp tờ khai lý lịch tư pháp | 2 | khong_nhan_ra | 1,2,5 | – | Đạt | – |
| H01 | Mẫu 02 điền bằng kiểu chữ giống viết tay (đo giới hạn, không chấm) | 2 | khop_mau | – | 3 | (đo giới hạn) | – |

**H01 – chữ kiểu viết tay:** 13/25 ô đọc được là “đạt”; trạng thái: cam_dam_nhiem=tu_kiem_tra, cha=dat, dan_toc=thieu, dia_chi_nhan=chua_doc_duoc, dien_thoai=luu_y, email=dat, gioi_tinh=dat, ho_ten=dat, kinh_gui=dat, loai_giay_to=thieu, me=dat, ngay_cap=luu_y, ngay_sinh=sai_dinh_dang, nhan_ket_qua=tu_kiem_tra, noi_cap=dat, noi_dk_ks=dat, noi_o=dat, quoc_tich=dat, so_giay_to=luu_y, so_luong=dat, tam_tru=de_trong, ten_khac=de_trong, thuong_tru=dat, vo_chong=dat, yeu_cau_phieu=tu_kiem_tra.

Giới hạn: chữ điền là chữ đánh máy trên nền trắng (như điền bằng máy tính rồi in); ảnh là bản quét, chưa
phải ảnh chụp điện thoại. Chữ viết tay: tesseract đọc kém – hệ thống báo “chưa đọc rõ, tự kiểm tra” thay vì
kết luận. Ô đánh dấu (□), chữ ký, con dấu không kiểm tra được – hiển thị trong mục “Ông/Bà tự kiểm tra”.
