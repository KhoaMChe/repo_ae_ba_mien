# Kịch bản demo 3 phút

Chuẩn bị: `make dev` (hoặc bản deploy đã mở /health trước), điện thoại chiếu màn hình hoặc
Chrome DevTools chế độ 360px; tab thứ hai mở sẵn dichvucong.gov.vn; tab thứ ba `/admin` đã đăng nhập.

| Thời gian | Thao tác | Lời nói (gợi ý) |
|---|---|---|
| 0:00–0:30 | Trên Cổng DVC gõ **“công chứng bằng”** → ra thủ tục *trái phiếu* | “Người dân gõ đúng cách họ nói thì Cổng trả về… thủ tục chào bán trái phiếu.” |
| 0:30–0:50 | Trên trợ lý gõ **“Tôi cần công chứng bằng đại học để nộp hồ sơ xin việc”** | “Trợ lý hiểu: mục đích là xin việc, việc cần là *sao y* – tên chính thức Chứng thực bản sao từ bản chính, mã 2.000815.” |
| 0:50–1:20 | Trả lời 5 câu, đều **Không**: nhận bản photo + đối chiếu? · cần giấy khai sinh? · sơ yếu lý lịch có xác nhận? · nơi tuyển nêu căn cứ luật đòi LLTP? · đã có VNeID mức 2? (chọn **Có** ở câu cuối để thấy bước quét QR) | “Chỉ hỏi câu nào làm thay đổi kết quả – tối đa 5 câu. Với câu hỏi thẳng ‘sao y’ chỉ cần 2–3 câu.” |
| 1:20–1:50 | Màn Tổng quan: chỉ vào khung xanh **Không cần làm** (Lý lịch tư pháp, Xác nhận cư trú…) | “Điểm khác biệt: nói rõ việc KHÔNG cần làm, kèm căn cứ – Luật 107/2025, Thông tư 116/2026.” |
| 1:50–2:15 | Bấm **Tiếp** → thẻ Sao y: mang gì, ảnh mẫu chụp đúng/sai, 5 bước tại quầy (quét QR → VNeID…), phí 2.000đ, nguồn | “Mọi dòng đều có nguồn và ngày kiểm tra; bước tại quầy lấy từ khảo sát thực địa P. Đông Hòa.” |
| 2:15–2:30 | Bấm **🔊 Đọc to** vài giây → **🖨 In phiếu** (phiếu A4 có ô tích + QR) | “Cho ông bà: chữ to, đọc to, in phiếu; hoặc gửi Zalo cho con cháu.” |
| 2:30–2:50 | Quay lại, đổi câu 1 thành **Có** → sao y chuyển sang *Không cần làm* | “Cùng đầu vào luôn cùng kết quả – đổi một câu trả lời, kết quả đổi đúng theo luật.” |
| 2:50–3:00 | Tab `/admin` → **▶ Chạy bộ kiểm thử** → **33/33 PASS** | “Đúng/sai rõ ràng: 33 tình huống chạy tự động sau mỗi lần sửa dữ liệu.” |

## Câu hỏi giám khảo hay gặp
Xem Mục 8.4 tài liệu tổng quan. Bổ sung:
- *“Nếu AI hiểu sai mục đích?”* → người dùng thấy dòng “Mình hiểu bạn cần: …” và có thể quay lại;
  AI không bao giờ tạo giấy tờ – chỉ chọn trong danh sách mục đích.
- *“Số liệu RQ1 dựa trên bao nhiêu câu?”* → nói thật cỡ mẫu (xem `research/data_card.md`) và rằng
  tập test đang được thay bằng câu khảo sát thật.
