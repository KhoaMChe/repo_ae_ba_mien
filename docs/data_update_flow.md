# Luồng cập nhật dữ liệu thủ tục

```mermaid
flowchart TB
  A([Luật đổi / phát hiện sai / có ghi chú thực địa mới]) --> B[Thành viên A nhập tay từ trang chi tiết Cổng<br/>vào data/procedures/&lt;mã&gt;.yaml]
  B --> C[Chuẩn hóa: tách giấy tờ thật / ghi chú / điều kiện<br/>→ documents, notes, rules]
  C --> D[Thêm phiên bản mới vào versions[]<br/>effective_date, checked_date, changelog<br/>GIỮ phiên bản cũ]
  D --> E[Thêm/sửa TestCase cho thay đổi này]
  E --> F["make test<br/>(validate + golden + pytest)"]
  F --> G{Có lỗi mới?}
  G -- Có --> C
  G -- Không --> H[Mở Pull Request]
  H --> I[Thành viên B duyệt chéo với văn bản gốc<br/>điền approved_by, bỏ needs_verification khi đã chắc]
  I --> J{Đồng ý?}
  J -- Không --> C
  J -- Có --> K[Merge → tăng manifest.data_version]
  K --> L([Phát hành: API tự nạp dữ liệu mới<br/>(content hash đổi → cache làm mới)])
```

## Quy tắc

- Không xóa phiên bản cũ: `Procedure.active_version(as_of)` chọn phiên bản theo ngày hiệu lực.
- Không có nguồn → không vào dữ liệu (validator bắt buộc `source` cho rule, giấy tờ, phí, bước, ghi chú).
- Chưa chắc → `needs_verification: true` + `note`; giao diện hiện nhãn “cần xác minh”.
- Ghi chú thực địa luôn gắn nơi + ngày + người ghi (`data/field_notes.yaml`), không suy rộng.
- Chỉ phát hành khi `make test` không có FAIL mới (CI chặn merge).
