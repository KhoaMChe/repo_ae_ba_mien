"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Notice } from "@/components/ui";

const COMMON = [
  { q: "Nộp hồ sơ xin việc", note: "Sao y bằng cấp, giấy khai sinh, lý lịch tư pháp, xác nhận cư trú" },
  { q: "Sao y bằng tốt nghiệp", note: "Chứng thực bản sao từ bản chính – mã 2.000815" },
  { q: "Xin lại giấy khai sinh", note: "Cấp bản sao Trích lục hộ tịch, bản sao Giấy khai sinh – mã 2.000635" },
  { q: "Nhờ người đi xin giấy khai sinh thay", note: "Văn bản ủy quyền, chứng thực chữ ký" },
];

interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
}

function getRecognition(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export default function Home() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [micOk, setMicOk] = useState(false);
  const [listening, setListening] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => setMicOk(getRecognition() !== null), []);

  const go = (q: string) => {
    const t = q.trim();
    if (t) router.push(`/tro-ly?q=${encodeURIComponent(t)}`);
  };

  const listen = () => {
    const R = getRecognition();
    if (!R) return;
    const r = new R();
    r.lang = "vi-VN";
    r.interimResults = false;
    r.onresult = (e) => {
      setText(e.results[0]?.[0]?.transcript ?? "");
      inputRef.current?.focus();
    };
    r.onend = () => setListening(false);
    setListening(true);
    r.start();
  };

  return (
    <div className="grid gap-6">
      <section className="panel" aria-labelledby="tra-cuu">
        <h1 id="tra-cuu" className="panel-head text-lg">
          Tra cứu thủ tục theo nhu cầu
        </h1>
        <form
          className="panel-body"
          onSubmit={(e) => {
            e.preventDefault();
            go(text);
          }}
        >
          <label htmlFor="q" className="mb-2 block text-lg font-semibold">
            Ông/Bà cần làm giấy tờ gì?
          </label>
          <p id="q-hint" className="mb-3 text-ink2">
            Nhập bằng lời thường, không cần biết tên thủ tục. Ví dụ: “sao y bằng đại học để nộp hồ sơ xin việc”.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              id="q"
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-describedby="q-hint"
              className="min-h-tap w-full rounded border border-ink2 bg-white px-4 text-lg"
              placeholder="Nhập nhu cầu"
              autoComplete="off"
            />
            <button type="submit" className="btn btn-primary sm:w-40" disabled={!text.trim()}>
              Tra cứu
            </button>
          </div>
          {micOk && (
            <button type="button" className="btn btn-plain mt-3 w-full sm:w-auto" onClick={listen}>
              {listening ? "Đang nghe, mời Ông/Bà nói…" : "Nói bằng giọng nói"}
            </button>
          )}
        </form>
      </section>

      <section className="panel" aria-labelledby="thuong-gap">
        <h2 id="thuong-gap" className="panel-head text-lg">
          Nhu cầu thường gặp
        </h2>
        <ul>
          {COMMON.map((c) => (
            <li key={c.q} className="border-b border-line last:border-b-0">
              <button
                type="button"
                onClick={() => go(c.q)}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-brand-soft"
              >
                <span>
                  <span className="block text-lg font-semibold text-brand">{c.q}</span>
                  <span className="block text-ink2">{c.note}</span>
                </span>
                <span aria-hidden="true" className="text-xl text-brand">
                  ›
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel" aria-labelledby="cach-dung">
        <h2 id="cach-dung" className="panel-head text-lg">
          Các bước thực hiện
        </h2>
        <ol className="panel-body grid gap-3 sm:grid-cols-3">
          {[
            ["Nêu nhu cầu", "Nhập hoặc nói việc cần làm."],
            ["Trả lời câu hỏi", "Tối đa 5 câu, chọn Có hoặc Không."],
            ["Nhận hướng dẫn", "Thủ tục cần và không cần thực hiện, hồ sơ, các bước tại nơi tiếp nhận, phí."],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-brand font-bold text-white">
                {i + 1}
              </span>
              <span>
                <span className="block font-semibold">{t}</span>
                <span className="text-ink2">{d}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <Notice tone="warn" title="Lưu ý">
        Thông tin chỉ để tham khảo; quy định có thể khác theo nơi nộp. Vui lòng xác nhận với cơ quan tiếp nhận hồ
        sơ. Xem <Link href="/huong-dan">Hướng dẫn sử dụng</Link>.
      </Notice>
    </div>
  );
}
