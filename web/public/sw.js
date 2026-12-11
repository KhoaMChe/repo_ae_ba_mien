// Service worker tối giản: network-first cho trang & API, cache-first CHỈ cho tài nguyên tĩnh có băm tên
// (/_next/static/* của bản build – đổi nội dung là đổi tên tệp, nên không bao giờ cũ).
// Mở lại được kế hoạch/phiếu đã xem khi mất mạng (ví dụ ngồi chờ ở UBND sóng yếu).
// Đổi CACHE khi sửa tệp này → bộ nhớ đệm cũ bị xóa ở bước activate.
const CACHE = "tro-ly-v2";
const PRECACHE = ["/", "/manifest.webmanifest", "/icon.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Không cache trang quản trị.
  if (url.pathname.startsWith("/admin") || url.pathname.startsWith("/backend/admin")) return;

  if (url.pathname.startsWith("/_next/static/")) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => put(req, res))));
    return;
  }
  // Trang, API, ảnh mẫu: luôn lấy bản mới; chỉ dùng bản đã lưu khi mất mạng.
  e.respondWith(
    fetch(req)
      .then((res) => put(req, res))
      .catch(() => caches.match(req).then((hit) => hit || caches.match("/"))),
  );
});

function put(req, res) {
  if (res.ok) {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy));
  }
  return res;
}
