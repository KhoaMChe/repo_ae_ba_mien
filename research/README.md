# /research – thực nghiệm DSC (tái lập được)

```bash
make setup-research     # pandas, sklearn, matplotlib (+ tùy chọn sentence-transformers)
make eval               # = python -m research.run_all ; NO_EMBEDDING=1 để bỏ e5
```
Seed cố định 42; phiên bản thư viện khóa trong `requirements.txt`.

| Câu hỏi | Mã | Đầu ra |
|---|---|---|
| RQ1 – truy xuất theo tình huống vs từ khóa | `rq1.py` | `results/rq1_retrieval.csv`, `rq1_ablation.csv`, `rq1_checklist_summary.csv`, `figures/rq1_*.png` |
| RQ2 – khoảng cách ngôn ngữ | `rq2_rq3.py` | `results/rq2_*.csv`, `figures/rq2_jaccard_by_intent.png` |
| RQ3 – chất lượng dữ liệu công khai | `rq2_rq3.py` | `results/rq3_*.csv` (+ Cohen's kappa khi có nhãn) |

Phân tích lỗi: `error_analysis.md` (phần trên tự sinh, phần “Nhận xét của nhóm” viết tay).
Nguồn, quyền sử dụng, chống rò rỉ: **`data_card.md`** – đọc trước khi trích số liệu.

## Việc nhóm cần làm thêm
1. Nhập 22 dòng “thành phần hồ sơ” 2.000635 vào `data/components_labels.csv`, 2 người gán nhãn
   `giay_to | ghi_chu | dieu_kien` độc lập → kappa.
2. Hỏi 1–2 chatbot AI phổ thông 33 tình huống, chấm vào `data/llm_baseline.csv`.
3. Ghi kết quả ô tìm kiếm Cổng cho **mọi** câu test vào `portal_search_log.csv` (+ ảnh chụp).
4. Thay tập test bằng câu khảo sát thật (xem data_card mục 2).
