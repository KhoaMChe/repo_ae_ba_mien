# /data – kho tri thức có phiên bản

| Tệp | Nội dung |
|---|---|
| `manifest.yaml` | `data_version`, ngày kiểm tra, câu lưu ý bắt buộc, trọng số hybrid |
| `procedures/<mã>.yaml` | Thủ tục + `versions[]` (căn cứ, phí, giấy tờ, rule, bước tại quầy, ghi chú) |
| `purposes.yaml` | Mục đích (intent), thủ tục thuộc mục đích (`include_when`), việc chuẩn bị thêm |
| `questions.yaml` | Câu hỏi làm rõ, `safe_default` cho “Không biết” |
| `lexicon.yaml` | Từ dân gian → slot (luật, không AI) |
| `field_notes.yaml` | Ghi chú thực địa (nơi, ngày, người ghi) |
| `testcases/*.yaml` | Tình huống kiểm thử (golden test) |
| `templates/*.yaml` | Mẫu giấy tờ chính thức để đối chiếu ảnh: ký hiệu, tiêu đề, nhãn từng mục (nguyên văn), trang mẫu, quy tắc nhận mẫu cũ hết hiệu lực, ngưỡng chất lượng ảnh |

Thêm mẫu mới: chép **nguyên văn** từ văn bản gốc (không gõ lại theo trí nhớ), ghi `source` có số hiệu văn
bản + URL + ngày đọc, xuất ảnh trang mẫu vào `web/public/mau/`, rồi thêm test ở `web/e2e/doc-check.spec.ts`.

## Quy tắc
1. Mọi rule/giấy tờ/phí/bước/ghi chú phải có `source {type, ref, url?, checked_date}`.
2. Chưa chắc → `needs_verification: true` + `note`. **Không tự bịa.**
3. Đổi nội dung → thêm phiên bản mới, giữ phiên bản cũ; chạy `make test` trước khi PR.
4. Viết `"yes"`/`"no"` trong ngoặc kép (YAML hiểu `yes` không ngoặc là `true`).
5. Biểu thức điều kiện: JSON-logic (`==`, `!=`, `in`, `and`, `or`, `!`, `var`) – xem `engine/logic.py`.

Kiểm tra: `python -m engine.validate data/ --list`. Luồng duyệt: [docs/data_update_flow.md](../docs/data_update_flow.md).
