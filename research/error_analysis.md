<!-- TỰ SINH bởi research/run_all.py – phần dưới dòng 'Nhận xét của nhóm' do nhóm viết tay -->
# Phân tích lỗi (tự sinh 04.12.2026 21:40)

Pipeline đầy đủ sai 3/32 truy vấn test.

| Truy vấn | Nhãn đúng | Dự đoán | Nguyên nhân (nhóm điền) |
|---|---|---|---|
| công ty bảo nộp hồ sơ ứng tuyển cần sao y gì không | xin_viec_nhap_hoc | sao_y_giay_to | |
| đi làm công nhân cần giấy tờ gì | xin_viec_nhap_hoc | sao_y_giay_to | |
| chứng thực điện tử | sao_y_giay_to | chung_thuc_chu_ky | |

BM25 thuần sai 2 truy vấn; ví dụ:

- “đi làm công nhân cần giấy tờ gì” → sao_y_giay_to (đúng: xin_viec_nhap_hoc)
- “chứng thực điện tử” → chung_thuc_chu_ky (đúng: sao_y_giay_to)

Truy vấn ngoài phạm vi bị nhận nhầm:

- “đăng ký kết hôn cần gì” → chung_thuc_chu_ky
- “gia hạn bằng lái xe” → sao_y_giay_to

Bỏ câu hỏi làm rõ: 4 TestCase sai checklist: TH14, TH15, TH16, TH20

## Nhận xét của nhóm

(Nhóm viết nguyên nhân cho từng lỗi ở đây.)
