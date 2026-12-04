# Quy trình hiện tại (as-is)

Dựng từ câu chuyện thật của nhóm (Mục 2.1) và luồng mã QR đã kiểm chứng tại UBND P. Đông Hòa ngày
03.12.2026 (Mục 2.2). Mermaid chưa có ký pháp BPMN chuẩn → dùng flowchart với làn (subgraph);
khi nộp báo cáo, vẽ lại bằng công cụ BPMN (bpmn.io / Camunda Modeler) theo đúng sơ đồ này.

```mermaid
flowchart TB
  subgraph DAN["👤 Người dân"]
    A([Có nhu cầu: nộp hồ sơ xin việc]) --> B[Không biết tên thủ tục<br/>“sao y”, “công chứng bằng”]
    B --> C[Tra Google / hỏi người quen]
    C --> D[Tìm trên Cổng DVC bằng từ đời thường]
    D --> E{Có kết quả đúng?}
    E -- "Không (0 kết quả hoặc sai:<br/>“công chứng bằng” → trái phiếu)" --> F[Đến UBND phường, không chắc mang gì]
    E -- "Có (chỉ khi gõ đúng tên chính thức)" --> F
    F --> G[Bốc số, chờ lượt<br/>có hôm 2–3 tiếng]
    G --> H{Chờ được?}
    H -- Không --> X1([Về, hôm khác đi lại])
    H -- Có --> I[Quét mã QR dán trên bàn quầy]
    I --> J[Bấm “Nộp trực tuyến”]
    J --> K{Đăng nhập được<br/>định danh điện tử?}
    K -- "Không (người lớn tuổi,<br/>chưa có VNeID mức 2)" --> X2([Kẹt – cần người giúp])
    K -- Có --> L[Điền tờ khai, tải ảnh giấy tờ]
    L --> M{Biết phải tải gì?}
    M -- "Không – không có hướng dẫn" --> N[Tự tra Google tại quầy]
    N --> O{Đủ giấy tờ?}
    M -- Có --> O
    O -- Thiếu --> X1
    O -- Đủ --> P[Đưa bản chính đối chiếu, đóng phí]
    P --> Q([Nhận kết quả])
  end
  subgraph CONG["🌐 Cổng DVC Quốc gia"]
    D -.-> D1[(Tìm theo từ khóa)]
    I -.-> I1[(Trang thủ tục đã chọn sẵn tỉnh/phường<br/>nhãn “DVCTT một phần”)]
    J -.-> J1[(sso.dancuquocgia.gov.vn)]
  end
  subgraph CB["🏛 Cán bộ một cửa UBND phường"]
    P -.-> P1[Đối chiếu bản chính, chứng thực]
  end
```

## Điểm đau (đánh số để đối chiếu với to-be)

| # | Điểm đau | Bằng chứng |
|---|---|---|
| P1 | Không biết tên thủ tục | 5/7 từ khóa đời thường cho 0 kết quả hoặc sai (Phụ lục A) |
| P2 | Không biết có cần làm không | NĐ 23/2015 Điều 6, NĐ 280/2025, Luật 107/2025, TT 116/2026 – nhiều trường hợp không cần |
| P3 | Không biết tải gì khi nộp trực tuyến tại quầy | Thực địa 03.12.2026 – trang không có hướng dẫn |
| P4 | Kẹt ở bước đăng nhập | Người không có VNeID mức 2 / không rành điện thoại |
| P5 | Đi lại nhiều lần | Chờ 2–3 tiếng, thiếu giấy |
