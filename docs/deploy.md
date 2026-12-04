# Triển khai miễn phí

## API → Render (hoặc Fly.io)
1. Đưa repo lên GitHub (công khai – thể lệ DSC yêu cầu BGK mở được).
2. Render → New → Web Service → chọn repo → **Runtime: Docker**, Dockerfile path `api/Dockerfile`,
   Docker context `.`.
3. Biến môi trường: `DEMO_OFFLINE=1`, `ADMIN_PASSWORD=<mật khẩu riêng>`,
   `PUBLIC_WEB_URL=https://<ten-web>.vercel.app`, `PLAN_DB=/tmp/plans.db`.
4. Kiểm tra `https://<api>.onrender.com/health` và `/docs`.
   Gói miễn phí ngủ sau 15 phút không dùng → **mở /health 1–2 phút trước khi demo**.

Fly.io: `fly launch --dockerfile api/Dockerfile` rồi `fly secrets set ADMIN_PASSWORD=...`.

## Web → Vercel
1. Vercel → Import repo → **Root Directory: `web`**.
2. Biến môi trường: `API_URL=https://<api>.onrender.com` (dùng cho rewrite `/backend/*`).
3. Deploy → mở trên điện thoại → "Thêm vào màn hình chính" để cài như app.

## Chế độ offline cho hội trường (mạng chập chờn)
- Chạy cục bộ trên laptop: `make dev` (API + web), điện thoại vào cùng Wi-Fi/hotspot của laptop
  và mở `http://<ip-laptop>:3000`.
- `DEMO_OFFLINE=1` tắt LLM; synonyms + BM25 không cần mạng.
- Luôn có **video demo dự phòng** (thể lệ khuyến nghị).
