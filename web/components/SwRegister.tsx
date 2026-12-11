"use client";

import { useEffect } from "react";

/**
 * Đăng ký service worker (cache các trang đã xem để mở lại khi mất mạng) – chỉ ở bản build.
 * Khi chạy dev: gỡ service worker còn sót từ lần chạy bản build trước, nếu không nó sẽ trả JS cũ
 * (tệp dev không băm tên) làm trang chạy mã cũ.
 */
export function SwRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      void navigator.serviceWorker.getRegistrations().then(async (regs) => {
        if (!regs.length) return;
        await Promise.all(regs.map((r) => r.unregister()));
        if ("caches" in window) await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
        location.reload();
      });
      return;
    }
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);
  return null;
}
