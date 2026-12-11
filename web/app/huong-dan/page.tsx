import { Breadcrumb } from "@/components/ui";

export const metadata = { title: "Hướng dẫn sử dụng – Trợ lý chuẩn bị hồ sơ" };

const ITEMS: [string, string][] = [
  [
    "Hệ thống làm gì?",
    "Từ nhu cầu Ông/Bà nêu bằng lời thường, hệ thống xác định thủ tục hành chính liên quan, nêu rõ thủ tục cần thực hiện và thủ tục không cần thực hiện, kèm thành phần hồ sơ, trình tự tại nơi tiếp nhận, phí và căn cứ pháp lý.",
  ],
  [
    "Thông tin lấy từ đâu?",
    "Từ trang công khai thủ tục hành chính trên Cổng Dịch vụ công Quốc gia, văn bản quy phạm pháp luật và khảo sát thực tế tại UBND phường. Mỗi dòng đều ghi nguồn và ngày kiểm tra. Mục ghi “Đang xác minh” là thông tin nhóm chưa đối chiếu xong với văn bản gốc.",
  ],
  [
    "Trí tuệ nhân tạo được dùng ở đâu?",
    "Chỉ để hiểu câu Ông/Bà nhập. Danh sách thủ tục, giấy tờ, phí và các bước được lấy từ bộ quy tắc đã kiểm thử, không do trí tuệ nhân tạo tự sinh.",
  ],
  [
    "Hệ thống có lưu thông tin cá nhân không?",
    "Không. Hệ thống không hỏi số định danh cá nhân, không gửi ảnh giấy tờ về máy chủ (ảnh chỉ xử lý trên thiết bị của Ông/Bà), không đăng nhập thay và không nộp hồ sơ thay. Kết quả tra cứu được giữ 7 ngày để Ông/Bà mở lại hoặc gửi cho người thân, sau đó tự xóa.",
  ],
  [
    "Đối chiếu giấy tờ hoạt động thế nào?",
    "Ông/Bà chọn giấy tờ, chụp đủ các trang (có thể thêm nhiều ảnh) rồi bấm Kiểm tra. Hệ thống so với mẫu do cơ quan nhà nước ban hành: đúng mẫu chưa, có phải mẫu cũ đã hết hiệu lực không, đủ trang chưa; sau đó chỉ ra mục bắt buộc còn bỏ trống, mục sai định dạng (ngày tháng, số giấy tờ, chữ in hoa…) hoặc điền nhầm ô. Ảnh được xử lý ngay trên điện thoại hoặc máy tính của Ông/Bà, không gửi đi và không lưu lại. Hệ thống không xác minh thông tin kê khai đúng sự thật và không xác nhận giấy tờ hợp lệ; chữ viết tay có thể chưa đọc được.",
  ],
  [
    "Người lớn tuổi sử dụng thế nào?",
    "Có thể bấm “Nghe đọc nội dung”, in phiếu hướng dẫn khổ A4 có ô đánh dấu, hoặc bấm “Gửi cho người thân” để con cháu hướng dẫn từ xa.",
  ],
];

export default function HuongDan() {
  return (
    <div>
      <Breadcrumb items={[{ label: "Hướng dẫn sử dụng" }]} />
      <section className="panel">
        <h1 className="panel-head text-lg">Hướng dẫn sử dụng</h1>
        <dl>
          {ITEMS.map(([q, a]) => (
            <div key={q} className="field">
              <dt className="field-label">{q}</dt>
              <dd>{a}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
