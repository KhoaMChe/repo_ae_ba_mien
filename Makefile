# Trợ lý chuẩn bị hồ sơ – lệnh chung. Chạy từ thư mục gốc repo.
# Windows (Git Bash) và Linux/macOS đều dùng được.

ifeq ($(OS),Windows_NT)
  PY := .venv/Scripts/python.exe
else ifneq ($(wildcard .venv/Scripts/python.exe),)
  PY := .venv/Scripts/python.exe
else
  PY := .venv/bin/python
endif
BOOT_PY ?= python3
export PYTHONIOENCODING := utf-8

.PHONY: setup setup-research test validate golden dev api web eval build-db docs-erd bench-doc bench-fill clean

setup:            ## Tạo venv, cài Python deps + web deps
	test -x $(PY) || $(BOOT_PY) -m venv .venv
	$(PY) -m pip install -q --upgrade pip
	$(PY) -m pip install -q -r requirements.txt
	cd web && npm install

setup-research:   ## Cài thêm deps cho thực nghiệm DSC (embedding cần torch – nặng)
	$(PY) -m pip install -q -r research/requirements.txt

validate:         ## Kiểm tra schema/nguồn/tham chiếu của /data
	$(PY) -m engine.validate data/

golden:           ## In bảng PASS/FAIL bộ tình huống mẫu
	$(PY) -m engine.golden

test: validate    ## validate + pytest (engine, golden, api)
	$(PY) -m pytest -q

build-db:         ## Build SQLite từ YAML (DATA_BACKEND=sqlite)
	$(PY) -m engine.repository build data api/knowledge.db

api:              ## Chạy API tại :8000 (docs: /docs)
	$(PY) -m uvicorn api.main:app --reload --port 8000

web:              ## Chạy web tại :3000
	cd web && npm run dev

dev:              ## Chạy API + web song song
	$(MAKE) -j2 api web

eval:             ## Chạy lại toàn bộ thực nghiệm DSC → research/results, research/figures
	$(PY) -m research.run_all

bench-doc:        ## Kiểm thử độ ổn định đối chiếu giấy tờ: 50 ảnh bộ chính + 50 ảnh bộ giữ lại (cần pymupdf)
	$(PY) research/scripts/download_mau_chinh_thuc.py
	$(PY) research/scripts/gen_doc_bench.py
	$(PY) research/scripts/gen_doc_bench.py --held-out
	-cd web && npx playwright test e2e/doc-bench.spec.ts --workers=2
	-cd web && BENCH_DIR=doc_bench_heldout npx playwright test e2e/doc-bench.spec.ts --workers=2
	$(PY) research/scripts/summarize_doc_bench.py "bộ chính"
	$(PY) research/scripts/summarize_doc_bench.py "bộ giữ lại" doc_bench_heldout

bench-fill:       ## Kiểm thử kiểm tra nội dung điền: tờ khai đã điền nhiều trang, OCR thật (cần pymupdf, Node)
	$(PY) research/scripts/download_mau_chinh_thuc.py
	$(PY) research/scripts/gen_fill_bench.py
	-cd web && npx playwright test e2e/fill-bench.spec.ts --workers=3
	$(PY) research/scripts/summarize_fill_bench.py

docs-erd:         ## Sinh docs/erd.md từ schema Pydantic
	$(PY) -m engine.tools.gen_erd > docs/erd.md

clean:
	rm -rf .pytest_cache api/plans.db data/.cache
