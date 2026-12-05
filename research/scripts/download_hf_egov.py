"""Tải kho 12.361 thủ tục (HungBB/egov-bot-data) về data/.cache/hf_egov/ cho RQ1-B và RQ3-B.

Chỉ tải file JSON. KHÔNG tải các file .pkl / .pkl.gz / .faiss của bộ dữ liệu (định dạng pickle có thể
chạy mã khi mở). Bộ dữ liệu không ghi giấy phép → chỉ dùng phân tích, không phát hành lại, không commit.

Chạy: python research/scripts/download_hf_egov.py
"""

from __future__ import annotations

from pathlib import Path

from huggingface_hub import hf_hub_download

ROOT = Path(__file__).resolve().parents[2]

if __name__ == "__main__":
    path = hf_hub_download(repo_id="HungBB/egov-bot-data", repo_type="dataset",
                           filename="toan_bo_du_lieu_final.json", local_dir=ROOT / "data/.cache/hf_egov")
    print("Đã tải:", path)
