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
  const [choice, setChoice] = useState<string | null>(null);
  const [purposes, setPurposes] = useState<PurposeInfo[] | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(true);

  const advance = useCallback(
    async (pid: string, ans: Answers, asked: string[]) => {
      setBusy(true);
      try {
        const res = await api.plan(pid, ans, asked);
        if (res.type === "plan") {
          router.push(`/ke-hoach/${res.plan_id}`);
          return;
        }
        setCurrent({ question: res.question, progress: res.progress });
        setChoice(null);
      } catch {
        setError(true);
      } finally {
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

  const submit = () => {
    if (!current || !purposeId || !choice) return;
    const next = { ...answers, [current.question.slot]: choice };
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
    setChoice(typeof prevChoice === "string" ? prevChoice : null);
  };

  const crumbs = [{ label: "Tra cứu theo nhu cầu" }];

  if (error) {
    return (
      <div>
        <Breadcrumb items={crumbs} />
        <Notice tone="stop" title="Không kết nối được máy chủ">
          Vui lòng kiểm tra kết nối mạng và thử lại.
        </Notice>
        <div className="mt-4">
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

  if (busy || !current) {
    return (
      <p role="status" className="py-10 text-center text-lg">
        Đang xử lý…
      </p>
    );
  }

  const { question, progress } = current;
  const options = [...question.options, UNKNOWN];
  const speakText = `${question.text_vi} ${question.help_vi ?? ""} Các lựa chọn: ${options
    .map((o) => o.label_vi)
    .join(", ")}.`;

  return (
    <div>
      <Breadcrumb items={crumbs} />
      {purposeName && (
        <div className="mb-4">
          <Notice tone="brand">
            Nhu cầu được xác định: <strong>{purposeName}</strong>
          </Notice>
        </div>
      )}
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="panel-body">
          <StepIndicator step={progress.step} total={progress.total} label="Câu hỏi" />
          <fieldset>
            <legend className="mb-2 text-xl font-bold leading-snug">{question.text_vi}</legend>
            {question.help_vi && <p className="mb-4 text-ink2">{question.help_vi}</p>}
            <div className="grid gap-2">
              {options.map((o) => (
                <label
                  key={o.value}
                  className={`flex min-h-tap cursor-pointer items-center gap-3 rounded border px-4 py-3 text-lg ${
                    choice === o.value ? "border-brand bg-brand-soft font-semibold" : "border-line bg-white"
                  }`}
                >
                  <input
                    type="radio"
                    name="answer"
                    value={o.value}
                    checked={choice === o.value}
                    onChange={() => setChoice(o.value)}
                    className="h-6 w-6 shrink-0 accent-brand"
                  />
                  {o.label_vi}
                </label>
              ))}
            </div>
          </fieldset>
          {choice === "unknown" && (
            <p className="mt-3 text-ink2">
              Hệ thống sẽ chọn phương án chuẩn bị đầy đủ hơn và ghi chú để Ông/Bà hỏi lại nơi tiếp nhận.
            </p>
          )}
        </div>
        <div className="grid gap-3 border-t border-line px-4 py-4 sm:grid-cols-2">
          <button type="submit" className="btn btn-primary sm:order-2" disabled={!choice}>
            Tiếp tục
          </button>
          <BackButton onClick={back} />
        </div>
      </form>
      <div className="mt-4">
        <SpeakButton text={speakText} />
      </div>
    </div>
  );
}

export default function TroLyPage() {
  return (
    <Suspense fallback={<p className="py-10 text-center">Đang tải…</p>}>
      <Flow />
    </Suspense>
  );
}
