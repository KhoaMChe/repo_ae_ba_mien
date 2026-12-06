# Kiểm thử độ ổn định – đối chiếu giấy tờ (bộ giữ lại – lần 5)

50 ảnh mô phỏng chụp điện thoại (`research/scripts/gen_doc_bench.py` --held-out, seed 2027, tham số xáo ngẫu nhiên), chạy qua quy trình thật
trên trình duyệt Chromium: chất lượng ảnh → OCR tesseract.js (vie) → đối chiếu mẫu `data/templates/`.

| Chỉ số | Kết quả |
|---|---|
| **Đạt / tổng số ca** | **49/50** |
| Báo nhầm “Đúng mẫu” cho giấy sai mẫu / mẫu cũ / giấy khác (nguy hiểm nhất) | 0/22 |
| Báo nhầm “sai mẫu / mẫu cũ” cho giấy đúng mẫu | 0/28 |
| Ảnh đúng mẫu, chụp điều kiện thường gặp → nhận đúng | 17/18 |
| Ảnh tốt bị gắn cờ chất lượng nhầm (làm phiền người dùng) | 1/18 (A12:loa_sang) |
| Thời gian xử lý mỗi ảnh (trung vị / lớn nhất) | 5.7s / 7.3s |

| Nhóm | Đạt |
|---|---|
| Đúng mẫu – điều kiện chụp thường gặp | 17/18 |
| Đúng mẫu – ảnh kém (được phép yêu cầu chụp lại, không được báo sai mẫu) | 10/10 |
| Ảnh bị cắt – phải yêu cầu chụp lại | 4/4 |
| Sai mẫu – tuyệt đối không được báo Đúng mẫu | 7/7 |
| Mẫu cũ hết hiệu lực (giả lập) – phải báo mẫu cũ | 3/3 |
| Giấy tờ khác – không được báo Đúng mẫu | 8/8 |

## Chi tiết

| Ca | Mô tả | Mong đợi | Kết luận | Đọc được | Đạt |
|---|---|---|---|---|---|
| A01 | Mẫu 02 tr.1, chụp thẳng | khop_mau | khop_mau | 18/18 | Đạt |
| A02 | Mẫu 02 tr.1, nghiêng 2° | khop_mau | khop_mau | 16/18 | Đạt |
| A03 | Mẫu 02 tr.1, nghiêng -3° | khop_mau | khop_mau | 16/18 | Đạt |
| A04 | Mẫu 02 tr.1, nghiêng 5° | khop_mau | khop_mau | 17/18 | Đạt |
| A05 | Mẫu 02 tr.1, nén JPEG mạnh (q=35) | khop_mau | khop_mau | 16/18 | Đạt |
| A06 | Mẫu 02 tr.1, ánh sáng lệch mạnh (100% → 60%) | khop_mau | khop_mau | 15/18 | Đạt |
| A07 | Mẫu 02 tr.1, giấy ngả vàng | khop_mau | khop_mau | 12/18 | Đạt |
| A08 | Mẫu 02 tr.1, nhiễu cảm biến nhẹ | khop_mau | khop_mau | 13/18 | Đạt |
| A09 | Mẫu 02 tr.1, méo phối cảnh nhẹ | khop_mau | khop_mau | 14/18 | Đạt |
| A10 | Mẫu 02 tr.1, giấy chiếm ~60% khung hình | khop_mau | doc_thieu | 9/18 | **KHÔNG** |
| A11 | Mẫu 02 tr.1, mờ nhẹ (σ=1.2) | khop_mau | khop_mau | 12/18 | Đạt |
| A12 | Mẫu 02 tr.1, độ phân giải điện thoại cũ (~1100px) | khop_mau | khop_mau | 11/18 | Đạt |
| A13 | Mẫu 02 tr.2, chụp thẳng | khop_mau | khop_mau | 1/1 | Đạt |
| A14 | Mẫu 02 tr.2, nghiêng 3° | khop_mau | khop_mau | 1/1 | Đạt |
| A15 | Mẫu 03 tr.1, chụp thẳng | khop_mau | khop_mau | 16/21 | Đạt |
| A16 | Mẫu 03 tr.1, nghiêng -2°, ánh sáng lệch | khop_mau | khop_mau | 19/21 | Đạt |
| A17 | Mẫu 03 tr.2, chụp thẳng | khop_mau | khop_mau | 5/5 | Đạt |
| A18 | Mẫu 03 tr.2, nén JPEG q=40 | khop_mau | khop_mau | 5/5 | Đạt |
| B01 | Mẫu 02 tr.1, bị lóa vùng giữa | khop_mau / doc_thieu / khong_nhan_ra | khop_mau | 12/18 | Đạt |
| B02 | Mẫu 02 tr.1, bóng tay/điện thoại đổ góc phải | khop_mau / doc_thieu / khong_nhan_ra | khop_mau | 14/18 | Đạt |
| B03 | Mẫu 02 tr.1, tối (chụp trong phòng thiếu sáng) | khop_mau / doc_thieu / khong_nhan_ra | khop_mau | 16/18 | Đạt |
| B04 | Mẫu 02 tr.1, mờ nặng (σ=3.5) | khop_mau / doc_thieu / khong_nhan_ra | khong_nhan_ra | 0/18 | Đạt |
| B05 | Mẫu 02 tr.1, độ phân giải rất thấp (~600px) | khop_mau / doc_thieu / khong_nhan_ra | doc_thieu | 5/18 | Đạt |
| B06 | Mẫu 02 tr.1, nghiêng 10° | khop_mau / doc_thieu / khong_nhan_ra | doc_thieu | 5/18 | Đạt |
| B07 | Mẫu 02 tr.1, méo phối cảnh mạnh | khop_mau / doc_thieu / khong_nhan_ra | khop_mau | 14/18 | Đạt |
| B08 | Mẫu 02 tr.1, nhiễu mạnh | khop_mau / doc_thieu / khong_nhan_ra | khop_mau | 15/18 | Đạt |
| B09 | Mẫu 03 tr.1, mờ nặng (σ=3) | khop_mau / doc_thieu / khong_nhan_ra | doc_thieu | 1/21 | Đạt |
| B10 | Mẫu 03 tr.1, lóa + nghiêng | khop_mau / doc_thieu / khong_nhan_ra | khop_mau | 20/21 | Đạt |
| C01 | Mẫu 02 tr.1, mất nửa dưới | doc_thieu / khong_nhan_ra | doc_thieu | 8/18 | Đạt |
| C02 | Mẫu 02 tr.1, mất 2/3 dưới | doc_thieu / khong_nhan_ra | doc_thieu | 4/18 | Đạt |
| C03 | Mẫu 02 tr.1, chỉ còn phần đầu (tiêu đề) | doc_thieu / khong_nhan_ra | doc_thieu | 1/18 | Đạt |
| C04 | Mẫu 03 tr.1, mất nửa dưới | doc_thieu / khong_nhan_ra | doc_thieu | 6/21 | Đạt |
| D01 | Cần mẫu 02, chụp mẫu 03 tr.1 | mau_khac | mau_khac | 18/21 | Đạt |
| D02 | Cần mẫu 02, chụp mẫu 03 tr.1 nghiêng 4° | mau_khac | mau_khac | 20/21 | Đạt |
| D03 | Cần mẫu 02, chụp mẫu 03 tr.1 mờ | mau_khac / doc_thieu / khong_nhan_ra | doc_thieu | 2/18 | Đạt |
| D04 | Cần mẫu 03, chụp mẫu 02 tr.1 | mau_khac | mau_khac | 17/18 | Đạt |
| D05 | Cần mẫu 03, chụp mẫu 02 tr.1 nghiêng -3° | mau_khac | mau_khac | 17/18 | Đạt |
| D06 | Cần mẫu 02, chụp mẫu 03 tr.2 | mau_khac | mau_khac | 5/5 | Đạt |
| D07 | Cần mẫu 03, chụp mẫu 02 tr.2 | mau_khac | mau_khac | 1/1 | Đạt |
| E01 | Tờ khai ký hiệu 03/2013/TT-LLTP, chụp thẳng | mau_cu | mau_cu | 14/18 | Đạt |
| E02 | Tờ khai ký hiệu 03/2013/TT-LLTP, nghiêng 3° | mau_cu | mau_cu | 17/18 | Đạt |
| E03 | Tờ khai ký hiệu 03/2013/TT-LLTP, nén JPEG q=40 | mau_cu | mau_cu | 17/18 | Đạt |
| F01 | Trang 1 nội dung Thông tư 101/2026 | mau_khac / mau_cu / khong_nhan_ra / doc_thieu | khong_nhan_ra | 1/18 | Đạt |
| F02 | Danh mục biểu mẫu (Phụ lục) | mau_khac / mau_cu / khong_nhan_ra / doc_thieu | khong_nhan_ra | 2/18 | Đạt |
| F03 | Phiếu lý lịch tư pháp số 1 (mẫu 06) | mau_khac / mau_cu / khong_nhan_ra / doc_thieu | mau_khac | 9/18 | Đạt |
| F04 | Phiếu lý lịch tư pháp số 2 (mẫu 07) | mau_khac / mau_cu / khong_nhan_ra / doc_thieu | mau_khac | 12/18 | Đạt |
| F05 | Phiếu tiếp nhận hồ sơ (mẫu 10) | mau_khac / mau_cu / khong_nhan_ra / doc_thieu | mau_khac | 5/18 | Đạt |
| F06 | Tờ khai điện tử tương tác (mẫu 04) | mau_khac / mau_cu / khong_nhan_ra / doc_thieu | mau_khac | 15/18 | Đạt |
| F07 | Tờ giấy trắng | mau_khac / mau_cu / khong_nhan_ra / doc_thieu | khong_nhan_ra | 0/18 | Đạt |
| F08 | Ảnh không phải giấy tờ (họa tiết ngẫu nhiên) | mau_khac / mau_cu / khong_nhan_ra / doc_thieu | khong_nhan_ra | 0/18 | Đạt |

Giới hạn: ảnh mô phỏng từ bản quét, chưa phải ảnh chụp thật; ca “mẫu cũ” là giả lập (sửa ký hiệu
trên mẫu mới). Cần bổ sung ảnh chụp thật bằng nhiều loại điện thoại trước khi kết luận cho người dùng.
