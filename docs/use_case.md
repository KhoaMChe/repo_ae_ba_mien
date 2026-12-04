# Use case

```mermaid
flowchart LR
  ND(["👤 Người dân"])
  NT(["👨‍👩‍👧 Người thân hỗ trợ"])
  QT(["🛠 Quản trị nội dung"])
  CONG[["🌐 Cổng DVC Quốc gia<br/>(hệ thống ngoài)"]]

  subgraph HT["Trợ lý chuẩn bị hồ sơ"]
    UC1((UC1 Nói mục đích<br/>chữ / giọng nói))
    UC2((UC2 Trả lời câu hỏi làm rõ))
    UC3((UC3 Xem kế hoạch<br/>cần / không cần làm))
    UC4((UC4 Nghe đọc to))
    UC5((UC5 In phiếu A4))
    UC6((UC6 Gửi cho con cháu))
    UC7((UC7 Mở trang nộp đúng thủ tục))
    UC8((UC8 Xem kế hoạch được chia sẻ))
    UC9((UC9 Xem thủ tục, phiên bản,<br/>mục cần xác minh))
    UC10((UC10 Chạy bộ kiểm thử))
    UC11((UC11 Cập nhật dữ liệu<br/>qua YAML + git))
  end

  ND --- UC1 & UC2 & UC3 & UC4 & UC5 & UC6 & UC7
  NT --- UC8 & UC4 & UC5
  QT --- UC9 & UC10 & UC11
  UC1 -. include .-> UC2
  UC2 -. include .-> UC3
  UC11 -. include .-> UC10
  UC7 --- CONG
```

## Đặc tả rút gọn

| UC | Tác nhân | Tiền điều kiện | Luồng chính | Ngoại lệ |
|---|---|---|---|---|
| UC1 | Người dân | – | Gõ/nói câu → hệ thống nhận diện mục đích + slot | Không nhận diện được → hiện danh sách mục đích để chọn |
| UC2 | Người dân | Đã có mục đích | Mỗi màn 1 câu; Có/Không/Không biết; tối đa 5 câu | “Không biết” → nhánh an toàn + lưu ý |
| UC3 | Người dân | Hết câu hỏi | Xem tổng quan → từng thủ tục → chuẩn bị thêm | Thủ tục “không làm được” hiện lý do + cách khác |
| UC6 | Người dân | Có plan_id | Web Share API → Zalo; fallback sao chép | Không chia sẻ được → gợi ý in/chụp màn hình |
| UC8 | Người thân | Có link | Mở `/ke-hoach/{id}` (giữ 7 ngày) | Hết hạn → làm lại |
| UC10 | Quản trị | Đăng nhập /admin | Chạy golden test, xem PASS/FAIL + diff | Có FAIL → không phát hành dữ liệu |
| UC11 | Quản trị | Quyền git | Sửa YAML → `make test` → PR → duyệt chéo → merge | Validator lỗi → CI chặn |
