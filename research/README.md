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

| RQ1-B – tìm đúng thủ tục trong **kho 12.361 thủ tục** (M1 khớp nguyên cụm ≈ ô tìm kiếm Cổng, M2 BM25, M3 e5, M4 RRF, M5 + từ điển; có dấu / không dấu) | `rq1_kho_lon.py` | `results/rq1b_kho_lon_*.csv`, `rq1b_run_config.json` |
| (tóm tắt + nhận xét RQ1-B) | – | **`rq1b_ket_qua.md`** |
| RQ3-B – chất lượng dữ liệu trên kho lớn (trường rỗng, phí bỏ trống, nhánh điều kiện) | `rq3_kho_lon.py` | `results/rq3_kho_lon_quality.json` |

RQ1-B, RQ3-B cần kho dữ liệu ngoài (không commit vì không rõ giấy phép):
```bash
python research/scripts/download_hf_egov.py          # → data/.cache/hf_egov/toan_bo_du_lieu_final.json
python research/rq1_kho_lon.py                       # cần sentence-transformers; lần đầu tính embedding vài phút
python research/rq3_kho_lon.py
```
Vì sao cần RQ1-B: `rq1.py` chỉ chọn 1 trong 6 mục đích nên mọi phương pháp đều gần trần (Recall@3 = 1,0),
không phân biệt được BM25 và tìm theo nghĩa. RQ1-B đo đúng bài toán của ô tìm kiếm Cổng: tìm 1 thủ tục trong
hơn 12 nghìn thủ tục. Phần checklist của `rq1.py` (tỷ lệ bỏ sót / thừa giấy tờ) vẫn giữ nguyên.

Kiểm thử độ ổn định tính năng đối chiếu giấy tờ (100 ảnh mô phỏng, OCR thật trên trình duyệt): `make bench-doc`
→ `results/doc_bench_summary*.md`, lịch sử các lần chạy và lỗi đã sửa: **`results/doc_bench_lich_su.md`**.
Kiểm tra nội dung điền (tờ khai đã điền, nhiều trang, lỗi cài sẵn: bỏ trống, sai định dạng, nhầm ô): `make bench-fill`
→ **`results/fill_bench_summary.md`**.

Phân tích lỗi: `error_analysis.md` (phần trên tự sinh, phần “Nhận xét của nhóm” viết tay).
Nguồn, quyền sử dụng, chống rò rỉ: **`data_card.md`** – đọc trước khi trích số liệu.

## Việc nhóm cần làm thêm
1. Nhập 22 dòng “thành phần hồ sơ” 2.000635 vào `data/components_labels.csv`, 2 người gán nhãn
   `giay_to | ghi_chu | dieu_kien` độc lập → kappa.
2. Hỏi 1–2 chatbot AI phổ thông 33 tình huống, chấm vào `data/llm_baseline.csv`.
3. Ghi kết quả ô tìm kiếm Cổng cho **mọi** câu test vào `portal_search_log.csv` (+ ảnh chụp).
4. Thay tập test bằng câu khảo sát thật (xem data_card mục 2).
