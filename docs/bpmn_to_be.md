# Quy trình đề xuất (to-be)

```mermaid
flowchart TB
  subgraph NHA["🏠 Ở nhà – Người dân (hoặc con cháu giúp)"]
    A([Có nhu cầu: nộp hồ sơ xin việc]) --> B[Nói/gõ mục đích bằng lời thường]
    B --> C[Trả lời 3–5 câu Có/Không]
    C --> D[Nhận kế hoạch:<br/>cần làm / KHÔNG cần làm, checklist,<br/>bước tại quầy, phí, nguồn]
    D --> E{Có thủ tục cần làm?}
    E -- "Không (vd nơi nhận chấp nhận<br/>bản photo + đối chiếu)" --> Z1([Chỉ mang bản gốc khi nộp – xong])
    E -- Có --> F[Mở trước trang nộp đúng thủ tục, đúng phường<br/>kiểm tra đăng nhập VNeID]
    F --> G[Chụp sẵn ảnh giấy tờ theo ảnh mẫu]
    G --> H[In phiếu A4 / gửi Zalo cho người thân]
  end
  subgraph TL["🤖 Trợ lý"]
    B -.-> T1[Hiểu câu hỏi<br/>synonyms + BM25 + embedding<br/>(AI chỉ ở bước này)]
    C -.-> T2[Chỉ hỏi câu làm thay đổi kết quả]
    D -.-> T3[Bộ luật tất định + dẫn nguồn từng dòng]
  end
  subgraph UB["🏛 UBND phường – đến 1 lần"]
    H --> I[Đến quầy, làm theo phiếu<br/>có nút 🔊 đọc to]
    I --> J[Quét QR → đăng nhập → tải ảnh đã chụp sẵn]
    J --> K[Đưa bản chính đối chiếu, đóng phí]
    K --> L([Nhận kết quả ngay lần đầu])
  end
  L -.-> M[Giai đoạn sau: báo lại “thực tế khác hướng dẫn”]
```

## Điểm đau được giải quyết

| As-is | To-be | Thành phần |
|---|---|---|
| P1 Không biết tên | Hiểu lời thường (“công chứng bằng” → 2.000815) | `engine/intent.py`, `data/lexicon.yaml` |
| P2 Không biết có cần không | Mục “Không cần làm” + lý do + căn cứ | rule `skip_procedure` |
| P3 Không biết tải gì | Checklist ảnh + ảnh mẫu đúng/sai | `Document.photo_guide`, `CounterStep` |
| P4 Kẹt đăng nhập | Kiểm tra VNeID trước ở nhà; hướng dẫn nộp giấy nếu không có | rule `R815-NO-VNEID*` |
| P5 Đi lại | Mang đủ ngay lần đầu; phiếu A4; gửi Zalo | `/print/[id]`, `/plan/{id}/share-text` |
