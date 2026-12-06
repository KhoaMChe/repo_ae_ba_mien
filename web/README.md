# /web – Next.js 14 PWA

`npm run dev` (cần API ở `API_URL`, mặc định http://localhost:8000; web gọi qua rewrite `/backend/*`).

| Trang | Nội dung |
|---|---|
| `/` | Ô “Bạn cần làm giấy tờ gì?”, micro (nếu trình duyệt hỗ trợ), 4 nút gợi ý |
| `/tro-ly` | Mỗi màn 1 câu: Có / Không / Không biết, thanh tiến độ, Quay lại, Đọc to |
| `/ke-hoach/[id]` | Kết quả từng bước: tổng quan (cần / **không cần** / không làm được) → mỗi thủ tục 1 thẻ |
| `/print/[id]` | Phiếu A4 chữ to, ô tích, QR mở lại kế hoạch |
| `/admin` | Danh sách thủ tục, phiên bản, mục cần xác minh, nút chạy bộ kiểm thử |
| `/doi-chieu` | Đối chiếu ảnh tờ khai với mẫu chính thức – chạy hoàn toàn trên trình duyệt (`lib/docCheck.ts`, `lib/ocr.ts`) |

Phong cách: cổng thông tin hành chính (dải đỏ sẫm, xanh dương đậm, viền mảnh, bảng biểu, breadcrumb, văn phong “Ông/Bà”, không emoji). Không dùng Quốc huy hay nhận diện cơ quan nhà nước; dải đầu trang ghi rõ đây là sản phẩm thử nghiệm của sinh viên. Trang thủ tục trình bày theo các mục công bố TTHC (Tên thủ tục, Mã, Cách thức, Thành phần hồ sơ, Trình tự, Thời hạn, Phí, Căn cứ pháp lý).
Thiết kế mọi lứa tuổi: chữ nội dung 18px, tiêu đề ≥ 24px, nút ≥ 56px, màu tương phản AA, chạy tốt ở 360px.
Đọc to: `lib/useSpeak.ts` (giọng `vi*`, tách câu ngắn, mp3 dự phòng trong `public/audio/`).
Kiểm thử: `npx playwright install chromium && npm run test:e2e` (tự bật API + web).
Ảnh mẫu `public/samples/*.svg` là **ảnh giả lập**.
