# Hướng dẫn chạy cho người mới

Làm theo thứ tự từ trên xuống. Sau khoảng 15 phút (phần lớn là thời gian tải thư viện), Ông/Bà sẽ mở được
ứng dụng tại http://localhost:3000.

Ứng dụng gồm 2 phần, phải **chạy cùng lúc**:

| Phần | Thư mục | Địa chỉ | Việc |
|---|---|---|---|
| API (Python) | `api/`, `engine/`, `data/` | http://localhost:8000 | Hiểu câu hỏi, lập kế hoạch thủ tục |
| Web (Next.js) | `web/` | http://localhost:3000 | Giao diện người dùng, đối chiếu ảnh giấy tờ |

---

## Bước 1 – Cài phần mềm (làm 1 lần)

| Phần mềm | Phiên bản | Tải ở đâu | Kiểm tra đã cài |
|---|---|---|---|
| Python | 3.11 trở lên | https://www.python.org/downloads/ – khi cài **tích ô “Add Python to PATH”** | `python --version` |
| Node.js | 20 trở lên (bản LTS) | https://nodejs.org | `node -v` |
| Git | bất kỳ | https://git-scm.com | `git --version` |

`make` là tùy chọn: có thì gõ lệnh ngắn hơn, không có thì dùng các lệnh đầy đủ ghi bên dưới.

Mở **PowerShell** (Windows) hoặc **Terminal** (macOS/Linux) và gõ 3 lệnh kiểm tra ở cột cuối. Lệnh nào báo
“not recognized / command not found” thì cài lại phần mềm đó rồi **mở cửa sổ terminal mới**.

## Bước 2 – Lấy mã nguồn (làm 1 lần)

```powershell
git clone <đường-dẫn-repo-của-nhóm>
cd Thi_HUIT
```

Đã có sẵn thư mục dự án thì bỏ qua bước này, chỉ cần `cd` vào thư mục đó.

## Bước 3 – Cài thư viện (làm 1 lần)

Chạy **từ thư mục gốc dự án** (thư mục có tệp `Makefile`).

**Windows (PowerShell):**
```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install --upgrade pip
.venv\Scripts\python.exe -m pip install -r requirements.txt
cd web
npm install
cd ..
```

**macOS / Linux:**
```bash
python3 -m venv .venv
.venv/bin/python -m pip install --upgrade pip
.venv/bin/python -m pip install -r requirements.txt
cd web && npm install && cd ..
```

Có `make` thì cả khối trên chỉ là: `make setup`.

## Bước 4 – Chạy ứng dụng (mỗi lần dùng)

Mở **2 cửa sổ terminal**, cả hai đứng ở thư mục gốc dự án.

**Cửa sổ 1 – API:**
```powershell
# Windows
.venv\Scripts\python.exe -m uvicorn api.main:app --reload --port 8000
# macOS / Linux
.venv/bin/python -m uvicorn api.main:app --reload --port 8000
```
Chờ đến dòng `Application startup complete.`

**Cửa sổ 2 – Web:**
```powershell
cd web
npm run dev
```
Chờ đến dòng `Ready`, rồi mở trình duyệt: **http://localhost:3000**

Có `make` thì một lệnh `make dev` chạy cả hai trong cùng một cửa sổ.

**Tắt:** bấm `Ctrl + C` ở từng cửa sổ.

## Bước 5 – Dùng thử

### Tra cứu theo nhu cầu
1. Trang chủ → gõ bằng lời thường, ví dụ `sao y bằng đại học`, `xin lại giấy khai sinh`, `tôi muốn đi xin việc`
   → bấm **Tra cứu**. Hoặc bấm một mục trong “Nhu cầu thường gặp”.
2. Bấm từng câu trả lời (Có / Không / Không rõ) – bấm là sang câu sau, không cần nút “Tiếp tục”.
3. Trang **Kết quả**: thủ tục cần/không cần làm, giấy tờ, phí, bước tại quầy, nguồn; nút Nghe đọc, In phiếu A4,
   Gửi cho người thân.

### Đối chiếu ảnh tờ khai với mẫu
1. Menu **Đối chiếu giấy tờ** (http://localhost:3000/doi-chieu) → chọn loại giấy tờ.
2. **Chụp hoặc chọn ảnh** – chọn được nhiều ảnh cùng lúc (mỗi trang/mặt một ảnh).
3. Bấm **Kiểm tra**. Lần đầu trình duyệt tải bộ đọc chữ tiếng Việt khoảng 10–20 MB nên mất khoảng nửa phút;
   các lần sau nhanh hơn. Ảnh chỉ xử lý trên máy, không gửi đi đâu.

**Ảnh mẫu để thử** nằm ở `data/.cache/fill_bench/` (ví dụ `f02_loi_t1.png` + `f02_dung_t2.png` cho “Tờ khai lý
lịch tư pháp – cá nhân tự yêu cầu”). Thư mục này **không có trong Git** – máy mới phải tự sinh ra, xem Bước 6
(`make bench-fill`). Hoặc dùng ảnh chụp tờ khai thật của Ông/Bà.

### Tài liệu API
http://localhost:8000/docs – thử trực tiếp các API `/intent`, `/plan`…

### Trang quản trị (tùy chọn)
Trang `/admin` cần mật khẩu. Đặt biến môi trường **trước khi** chạy API ở cửa sổ 1:
```powershell
$env:ADMIN_PASSWORD = "mat-khau-tuy-chon"     # Windows PowerShell
export ADMIN_PASSWORD=mat-khau-tuy-chon       # macOS / Linux
```

## Bước 6 – Chạy kiểm thử (dành cho người sửa mã)

| Việc | Lệnh (từ thư mục gốc) | Thời gian |
|---|---|---|
| Kiểm tra dữ liệu `/data` | `.venv\Scripts\python.exe -m engine.validate data/` | vài giây |
| Kiểm thử engine + API | `.venv\Scripts\python.exe -m pytest -q` | ~30 giây |
| Kiểm thử giao diện | `cd web` → `npx playwright install chromium` (1 lần) → `npx playwright test e2e/smoke.spec.ts e2e/doc-check.spec.ts` | ~2 phút |
| Bộ ảnh tờ khai đã điền (sinh ảnh mẫu ở `data/.cache/fill_bench/`) | `make setup-research` (1 lần) → `make bench-fill` | ~3 phút |
| Bộ 100 ảnh nhận dạng mẫu | `make bench-doc` | ~8 phút |

Có `make` thì 2 dòng đầu gộp thành `make test`. Kiểm thử giao diện tự bật API và web nếu chưa chạy; đang chạy
sẵn thì dùng luôn.

**Sửa dữ liệu trong `/data` xong luôn chạy `engine.validate`** – mọi dòng phải có nguồn, sai là báo lỗi.

---

## Gặp lỗi thường gặp

| Hiện tượng | Nguyên nhân | Cách xử lý |
|---|---|---|
| Web báo **“Không kết nối được máy chủ”** | Chưa chạy API (cửa sổ 1) | Chạy lệnh ở Bước 4 – cửa sổ 1, rồi bấm **Thử lại** |
| `EADDRINUSE` / `address already in use` / cổng 3000 hoặc 8000 đã bị dùng | Máy chủ cũ vẫn đang chạy | Dùng luôn máy chủ đó, hoặc tắt cửa sổ terminal cũ. Windows: `netstat -ano \| findstr :3000` rồi `taskkill /PID <số> /F` |
| `python` / `node` / `npm` **is not recognized** | Chưa cài hoặc chưa thêm vào PATH | Cài lại (tích “Add to PATH”), mở terminal mới |
| PowerShell báo **running scripts is disabled** khi gõ `npm` | Chính sách chạy script của Windows | Chạy 1 lần: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| `No module named uvicorn` / `fastapi` | Chưa cài thư viện hoặc gọi nhầm Python ngoài `.venv` | Làm lại Bước 3; luôn gọi `.venv\Scripts\python.exe` |
| Trang hiển thị cũ, bấm không phản hồi sau khi cập nhật mã | Trình duyệt giữ bản cũ đã lưu | Bấm **Ctrl + Shift + R**; vẫn lỗi thì F12 → Application → Storage → **Clear site data** |
| Đối chiếu ảnh đứng ở “Đang tải bộ đọc chữ” lâu | Lần đầu tải 10–20 MB dữ liệu tiếng Việt, cần mạng | Chờ; kiểm tra mạng; các lần sau dùng bản đã tải |
| Nút chụp camera không mở trên điện thoại (mở qua `http://<IP-máy-tính>:3000`) | Trình duyệt chỉ cho dùng camera trên HTTPS | Dùng nút chọn ảnh có sẵn trong máy, hoặc thử trên máy tính tại `localhost` |
| `npm install` lỗi mạng / rất chậm | Mạng chặn hoặc chậm | Thử lại; đổi mạng; xóa `web/node_modules` rồi cài lại |

## Cấu hình tùy chọn (không bắt buộc)

Đặt biến môi trường trước khi chạy API:

| Biến | Tác dụng |
|---|---|
| `ADMIN_PASSWORD` | Mật khẩu trang `/admin` |
| `LLM_PROVIDER=anthropic` + `ANTHROPIC_API_KEY` | Dùng LLM cho bước hiểu câu hỏi (cần thêm `pip install anthropic`). Không đặt vẫn chạy đầy đủ (từ điển + BM25) |
| `DEMO_OFFLINE=1` | Tắt mọi gọi mạng ra ngoài khi trình diễn |
| `PLAN_DB=:memory:` | Không ghi kế hoạch ra tệp `api/plans.db` |

Thắc mắc về kiến trúc, dữ liệu, nguyên tắc: đọc [README.md](README.md) và [CLAUDE.md](CLAUDE.md).
