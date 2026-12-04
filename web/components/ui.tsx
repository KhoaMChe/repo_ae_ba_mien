"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, viDate } from "@/lib/api";
import type { Source } from "@/lib/types";
import { useSpeak } from "@/lib/useSpeak";

export function Breadcrumb({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Đường dẫn" className="no-print mb-4 text-sm text-ink2">
      <ol className="flex flex-wrap items-center gap-x-2">
        <li>
          <Link href="/">Trang chủ</Link>
        </li>
        {items.map((it) => (
          <li key={it.label} className="flex items-center gap-x-2">
            <span aria-hidden="true">/</span>
            {it.href ? <Link href={it.href}>{it.label}</Link> : <span aria-current="page">{it.label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function StepIndicator({ step, total, label = "Bước" }: { step: number; total: number; label?: string }) {
  return (
    <div className="mb-4">
      <p className="mb-2 font-semibold text-ink2">
        {label} {step}/{total}
      </p>
      <ol className="flex gap-1" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <li key={i} className={`h-2 flex-1 ${i < step ? "bg-brand" : "bg-line"}`} />
        ))}
      </ol>
    </div>
  );
}

export function BackButton({ onClick, label = "Quay lại" }: { onClick?: () => void; label?: string }) {
  const router = useRouter();
  return (
    <button type="button" className="btn btn-plain no-print" onClick={onClick ?? (() => router.back())}>
      {label}
    </button>
  );
}

export function SpeakButton({ text, audio }: { text: string; audio?: string }) {
  const { state, speak, stop } = useSpeak();
  return (
    <div className="no-print">
      {state === "speaking" ? (
        <button type="button" className="btn btn-secondary w-full" onClick={stop}>
          Dừng đọc
        </button>
      ) : (
        <button type="button" className="btn btn-secondary w-full" onClick={() => void speak(text, audio)}>
          Nghe đọc nội dung
        </button>
      )}
      {state === "no-voice" && (
        <p role="status" className="mt-2 border-l-4 border-warn bg-warn-soft p-3 text-warn-ink">
          Thiết bị chưa có giọng đọc tiếng Việt. Vào Cài đặt, mục Ngôn ngữ, phần Chuyển văn bản thành giọng nói để
          cài giọng tiếng Việt.
        </p>
      )}
      {state === "unsupported" && (
        <p role="status" className="mt-2 border-l-4 border-warn bg-warn-soft p-3 text-warn-ink">
          Trình duyệt này không hỗ trợ chức năng đọc nội dung.
        </p>
      )}
    </div>
  );
}

export function ShareButton({ planId }: { planId: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  const onShare = async () => {
    setMsg(null);
    try {
      const text = await api.shareText(planId);
      if (typeof navigator !== "undefined" && "share" in navigator) {
        try {
          await navigator.share({ title: "Hướng dẫn chuẩn bị hồ sơ", text });
          return;
        } catch (e) {
          if ((e as DOMException).name === "AbortError") return;
        }
      }
      await navigator.clipboard.writeText(text);
      setMsg("Đã sao chép nội dung. Mở Zalo hoặc tin nhắn và dán để gửi cho người thân.");
    } catch {
      setMsg("Không chia sẻ được. Vui lòng in phiếu hoặc chụp màn hình.");
    }
  };
  return (
    <div className="no-print">
      <button type="button" className="btn btn-secondary w-full" onClick={() => void onShare()}>
        Gửi cho người thân
      </button>
      {msg && (
        <p role="status" className="mt-2 border-l-4 border-brand bg-brand-soft p-3">
          {msg}
        </p>
      )}
    </div>
  );
}

const SOURCE_TYPE: Record<Source["type"], string> = {
  tthc: "Thủ tục hành chính",
  van_ban: "Văn bản",
  thuc_dia: "Khảo sát thực địa",
  cong_dvc: "Cổng Dịch vụ công Quốc gia",
  nhom_de_xuat: "Nhóm biên soạn",
};

export function SourceLine({ source }: { source: Source }) {
  return (
    <p className="src mt-1">
      Nguồn: {SOURCE_TYPE[source.type]} –{" "}
      {source.url ? (
        <a href={source.url} target="_blank" rel="noreferrer">
          {source.ref}
        </a>
      ) : (
        source.ref
      )}
      ; kiểm tra ngày {viDate(source.checked_date)}.
      {source.needs_verification && <span className="tag tag-warn ml-2">Đang xác minh</span>}
    </p>
  );
}

export function Notice({ tone = "brand", title, children }: {
  tone?: "brand" | "ok" | "stop" | "warn";
  title?: string;
  children: React.ReactNode;
}) {
  const cls = {
    brand: "border-brand bg-brand-soft",
    ok: "border-ok bg-ok-soft text-ok-ink",
    stop: "border-stop bg-stop-soft text-stop-ink",
    warn: "border-warn bg-warn-soft text-warn-ink",
  }[tone];
  return (
    <div className={`border-l-4 p-4 ${cls}`} role="note">
      {title && <p className="mb-1 font-bold">{title}</p>}
      {children}
    </div>
  );
}
