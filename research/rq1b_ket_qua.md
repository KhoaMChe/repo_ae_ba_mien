# RQ1-B – Kết quả tìm thủ tục trong kho 12.361 thủ tục (chạy 05.12.2026)

Cấu hình: `research/results/rq1b_run_config.json` (e5-small, seed 42, K = 10). 32 câu hỏi đời thường có
mã thủ tục đúng, 5 thủ tục gói xin việc; một câu tính là đúng nếu bất kỳ biến thể địa phương nào của thủ tục
đúng xuất hiện (18 bản ghi, `rq1b_gold.csv`). Số liệu sơ bộ: n = 32, khoảng tin cậy rộng.

| Phương pháp | Có dấu: Hit@1 | Có dấu: Hit@5 [KTC 95%] | Không dấu: Hit@5 | Tỷ lệ 0 kết quả |
|---|---|---|---|---|
| M1 khớp nguyên cụm (≈ ô tìm kiếm Cổng) | 0,03 | 0,03 [0,00–0,09] | 0,03 | **0,97** |
| M2 BM25 (âm tiết + cặp âm tiết) | 0,44 | **0,50** [0,34–0,66] | 0,50 | 0 |
| M3 tìm theo nghĩa (multilingual-e5-small) | 0,19 | 0,22 [0,09–0,38] | **0,03** | 0 |
| M4 kết hợp RRF (M2 + M3) | 0,22 | 0,34 [0,19–0,50] | 0,34 | 0 |
| M5 M4 + từ điển tên đời thường (cận trên lạc quan) | 0,63 | 0,66 [0,50–0,81] | 0,66 | 0 |

Câu theo mục đích (“hồ sơ xin việc cần những giấy tờ gì”, “chuẩn bị giấy tờ nhập học cho con”): trong
top-10 của mọi phương pháp tìm được **0–1** trên 3–5 thủ tục của gói (`rq1b_kho_lon_life_event.csv`).

## Nhận xét (nhóm cần đọc lại và sửa lời)
1. **Khớp nguyên cụm gần như vô dụng với câu đời thường**: 31/32 câu ra 0 kết quả – khớp với quan sát trên
   ô tìm kiếm Cổng (nhật ký 19 lần thử).
2. **Tìm theo nghĩa bằng mô hình đa ngôn ngữ nhỏ KHÔNG tốt hơn BM25** trên bài toán này; bỏ dấu thì gần như
   hỏng (0,03). Ví dụ lỗi: “sao y bằng đại học” → “Xét cấp bằng tiến sĩ”; “photo công chứng” → “Thành lập Văn
   phòng công chứng”. Mô hình bắt chủ đề (bằng cấp, công chứng) nhưng không bắt được *hành động* người dân
   cần. Kết hợp RRF vì vậy kéo BM25 xuống. → Hướng tiếp: thử mô hình tiếng Việt (ví dụ
   `bkai-foundation-models/vietnamese-bi-encoder`) và chỉ mục theo tên + tên đời thường.
3. **Từ điển tên đời thường là phần đóng góp lớn nhất** (0,34 → 0,66), nhưng là cận trên vì từ điển và câu
   hỏi cùng nhóm/AI viết. Alias trùng khít câu hỏi bị loại để giảm rò rỉ, nên “sao y”, “photo công chứng”
   vẫn sai ở M5 – đúng như thiết kế.
4. **Tìm kiếm thủ tục không giải được câu hỏi theo mục đích** → lý do sản phẩm cần bảng *mục đích → thủ tục*
   và bộ luật (phần checklist của `rq1.py`: tỷ lệ bỏ sót 0% / 21% / 43%).
5. Một số lỗi là do **thủ tục gần giống**: “xin lý lịch tư pháp” → “Cấp Phiếu LLTP theo yêu cầu của cơ quan
   nhà nước, tổ chức” (thủ tục anh em). Cần nhóm duyệt lại nhãn đúng cho các trường hợp này.

Giới hạn: câu hỏi do nhóm viết (chưa phải câu khảo sát thật); kho là Cổng cũ (bên thứ ba thu thập, không ghi
giấy phép); nhãn đúng khớp theo tên nên có thể sót biến thể.
