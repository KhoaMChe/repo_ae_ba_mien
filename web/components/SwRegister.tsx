"use client";

import { useEffect } from "react";

/** Đăng ký service worker (cache các trang đã xem để mở lại khi mất mạng). */
export function SwRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);
  return null;
}
