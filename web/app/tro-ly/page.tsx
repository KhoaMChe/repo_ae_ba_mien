"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { BackButton, Breadcrumb, Notice, SpeakButton, StepIndicator } from "@/components/ui";
import { api } from "@/lib/api";
import type { Progress, PurposeInfo, Question } from "@/lib/types";

type Answers = Record<string, string | number>;

interface HistoryEntry {
  question: Question;
  progress: Progress;
}

const UNKNOWN = { value: "unknown", label_vi: "Không rõ" };

function Flow() {
  const router = useRouter();
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const [purposeId, setPurposeId] = useState<string | null>(params.get("purpose"));
  const [purposeName, setPurposeName] = useState("");
  const [answers, setAnswers] = useState<Answers>({});
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [current, setCurrent] = useState<HistoryEntry | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [purposes, setPurposes] = useState<PurposeInfo[] | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(true);

  const advance = useCallback(
    async (pid: string, ans: Answers, asked: string[]) => {
      setBusy(true);
      try {
        const res = await api.plan(pid, ans, asked);
        if (res.type === "plan") {
          // Giữ trạng thái bận cho tới khi sang trang kế hoạch – tránh bấm thêm lần nữa.
          router.push(`/ke-hoach/${res.plan_id}`);
          return;
        }
        setCurrent({ question: res.question, progress: res.progress });
        setPicked(null);
        setBusy(false);
      } catch {
        setError(true);
        setBusy(false);
      }
    },
    [router],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await api.purposes();
        if (cancelled) return;
        if (purposeId) {
          setPurposeName(list.find((p) => p.id === purposeId)?.name ?? "");
          await advance(purposeId, {}, []);
          return;
        }
        if (!q) {
          setPurposes(list);
          setBusy(false);
          return;
        }
        const det = await api.intent(q);
        if (cancelled) return;
        if (!det.intent_id) {
          setPurposes(list);
          setBusy(false);
          return;
        }
        setPurposeId(det.intent_id);
        setPurposeName(det.purpose_name ?? "");
        setAnswers(det.slots);
        if (det.question && det.progress) {
          setCurrent({ question: det.question, progress: det.progress });
          setBusy(false);
        } else {
          await advance(det.intent_id, det.slots, []);
        }
      } catch {
        setError(true);
        setBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Chỉ chạy một lần khi mở trang.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Bấm một đáp án là sang câu tiếp theo ngay – không cần nút "Tiếp tục". */
  const answer = (value: string) => {
    if (!current || !purposeId || busy) return;
    setPicked(value);
    const next = { ...answers, [current.question.slot]: value };
    const asked = [...history.map((h) => h.question.id), current.question.id];
    setHistory([...history, current]);
    setAnswers(next);
    void advance(purposeId, next, asked);
  };

  const back = () => {
    const prev = history[history.length - 1];
    if (!prev) {
      router.push("/");
      return;
    }
    const next = { ...answers };
    const prevChoice = next[prev.question.slot];
    delete next[prev.question.slot];
    setAnswers(next);
    setHistory(history.slice(0, -1));
    setCurrent(prev);
    setPicked(typeof prevChoice === "string" ? prevChoice : null);
  };

  const retry = () => {
    setError(false);
    if (purposeId) void advance(purposeId, answers, history.map((h) => h.question.id));
    else router.refresh();
  };

  const crumbs = [{ label: "Tra cứu theo nhu cầu" }];

  if (error) {
    return (
      <div>
        <Breadcrumb items={crumbs} />
        <Notice tone="stop" title="Không kết nối được máy chủ">
          Vui lòng kiểm tra kết nối mạng và thử lại.
        </Notice>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <button type="button" className="btn btn-primary" onClick={retry}>
            Thử lại
          </button>
          <BackButton onClick={() => router.push("/")} label="Về trang chủ" />
        </div>
      </div>
    );
  }

  if (purposes) {
    return (
      <div>
        <Breadcrumb items={crumbs} />
        <section className="panel">
          <h1 className="panel-head text-lg">Chọn nhu cầu</h1>
          <div className="panel-body">
            {q && (
              <p className="mb-3">
                Hệ thống chưa xác định được nhu cầu “{q}”. Ông/Bà vui lòng chọn nhu cầu gần nhất dưới đây.
              </p>
            )}
          </div>
          <ul>
            {purposes.map((p) => (
              <li key={p.id} className="border-t border-line">
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-brand-soft"
                  onClick={() => router.replace(`/tro-ly?purpose=${p.id}`)}
                >
                  <span>
                    <span className="block text-lg font-semibold text-brand">{p.name}</span>
                    <span className="block text-ink2">{p.description}</span>
                  </span>
                  <span aria-hidden="true" className="text-xl text-brand">
                    ›
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <div className="mt-4">
          <BackButton onClick={() => router.push("/")} />
        </div>
      </div>
    );
  }

  if (!current) {
    return (
      <p role="status" className="py-10 text-center text-lg">
        Đang xử lý…
      </p>
    );
  }

  const { question, progress } = current;
  const speakText = `${question.text_vi} ${question.help_vi ?? ""} Các lựa chọn: ${[...question.options, UNKNOWN]
    .map((o) => o.label_vi)
    .join(", ")}.`;
  const last = history[history.length - 1];
  const lastAnswer = last ? answers[last.question.slot] : undefined;
  const lastLabel = last?.question.options.find((o) => o.value === lastAnswer)?.label_vi ?? (lastAnswer === "unknown" ? UNKNOWN.label_vi : null);

  return (
    <div>
      <Breadcrumb items={crumbs} />
      <section className="panel" aria-busy={busy}>
        <div className="panel-body">
          {purposeName && (
            <p className="mb-3 text-ink2">
              Nhu cầu: <strong className="text-ink">{purposeName}</strong>
            </p>
          )}
          <StepIndicator step={progress.step} total={progress.total} label="Câu hỏi" />
          <h1 id="cau-hoi" className="mb-2 text-xl font-bold leading-snug">
            {question.text_vi}
          </h1>
          {question.help_vi && <p className="mb-4 text-ink2">{question.help_vi}</p>}
          <div role="group" aria-labelledby="cau-hoi" className="grid gap-2">
            {question.options.map((o) => (
              <button
                key={o.value}
                type="button"
                className={`choice ${picked === o.value ? "border-brand bg-brand-soft font-semibold" : ""}`}
                disabled={busy}
                data-testid={`opt-${o.value}`}
                onClick={() => answer(o.value)}
              >
                <span>{o.label_vi}</span>
                <span aria-hidden="true" className="text-xl text-brand">
                  ›
                </span>
              </button>
            ))}
            <button
              type="button"
              className={`choice border-dashed text-ink2 ${picked === UNKNOWN.value ? "border-brand bg-brand-soft" : ""}`}
              disabled={busy}
              data-testid="opt-unknown"
              onClick={() => answer(UNKNOWN.value)}
            >
              <span>
                <span className="block">{UNKNOWN.label_vi}</span>
                <span className="block text-base">Hệ thống chọn phương án chuẩn bị đầy đủ hơn và ghi chú để hỏi lại nơi nộp.</span>
              </span>
            </button>
          </div>
          {busy && (
            <p role="status" className="mt-3 text-ink2">
              Đang chuyển sang bước tiếp theo…
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3">
          <BackButton onClick={back} label={last ? "Quay lại câu trước" : "Quay lại"} />
          {last && lastLabel && (
            <span className="text-ink2">
              Câu trước: <strong className="text-ink">{lastLabel}</strong>
            </span>
          )}
        </div>
      </section>
      <div className="mt-4">
        <SpeakButton text={speakText} />
      </div>
    </div>
  );
}

/** Đổi ?q / ?purpose trên cùng trang (vd. bấm một nhu cầu trong danh sách) → dựng lại luồng từ đầu. */
function KeyedFlow() {
  const params = useSearchParams();
  return <Flow key={params.toString()} />;
}

export default function TroLyPage() {
  return (
    <Suspense fallback={<p className="py-10 text-center">Đang tải…</p>}>
      <KeyedFlow />
    </Suspense>
  );
}
