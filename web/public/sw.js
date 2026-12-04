// Service worker tối giản: network-first cho trang & API kế hoạch, cache-first cho tài nguyên tĩnh.
// Mở lại được kế hoạch/phiếu đã xem khi mất mạng (ví dụ ngồi chờ ở UBND sóng yếu).
const CACHE = "tro-ly-v1";
const STATIC = ["/", "/manifest.webmanifest", "/icon.svg", "/samples/chup-dung.svg", "/samples/chup-sai.svg"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(STATIC)));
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

  const isStatic = url.pathname.startsWith("/_next/static") || STATIC.includes(url.pathname);
  if (isStatic) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => put(req, res))));
    return;
  }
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
