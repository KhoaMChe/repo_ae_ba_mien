"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Breadcrumb, Notice, StepIndicator } from "@/components/ui";
import { viDate } from "@/lib/api";
import { assessQuality, type DocTemplate, type FillEntry, type QualityCheck, type Verdict } from "@/lib/docCheck";
import { buildReport, type DocReport } from "@/lib/docReport";
import { PROBLEM, REVIEW, type EntryResult } from "@/lib/fillCheck";
import { downscale, prepareImage, recognizeMany } from "@/lib/ocr";

const MAX_PHOTOS = 6;

const VERDICT: Record<Verdict, { label: string; tone: "ok" | "stop" | "warn" }> = {
  khop_mau: { label: "Đúng mẫu", tone: "ok" },
  mau_khac: { label: "Không đúng mẫu", tone: "stop" },
  mau_cu: { label: "Mẫu cũ, đã hết hiệu lực", tone: "stop" },
  doc_thieu: { label: "Chưa đọc đủ – nên chụp lại", tone: "warn" },
  khong_nhan_ra: { label: "Không nhận ra mẫu", tone: "warn" },
};

interface Photo {
  id: number;
  name: string;
  url: string;
  canvas: HTMLCanvasElement | null;
  quality: QualityCheck[] | null;
  failed: boolean;
}

type Step = "chon" | "anh" | "ket_qua";

/** Tên hiển thị của một ô: ô không đánh số (vd “Số”, “Nơi cấp”) gắn với mục đánh số đứng trước. */
function entryLabel(entries: FillEntry[], e: FillEntry): string {
  if (e.item !== null) return `Mục ${e.item}. ${e.anchor}`;
  const idx = entries.indexOf(e);
  const parent = entries.slice(0, idx).reverse().find((x) => x.item !== null);
  return parent ? `Mục ${parent.item} – ${e.anchor}` : e.anchor;
}

function Checker() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [templates, setTemplates] = useState<DocTemplate[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const selectedId = params.get("mau");
  const [step, setStep] = useState<Step>(selectedId ? "anh" : "chon");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [running, setRunning] = useState<{ index: number; progress: number } | null>(null);
  const [report, setReport] = useState<DocReport | null>(null);
  const [texts, setTexts] = useState<string[]>([]);
  const debug = params.get("debug") === "1";
  const [runError, setRunError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const nextId = useRef(1);
  const topRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/backend/templates")
      .then((r) => r.json() as Promise<DocTemplate[]>)
      .then((ts) => setTemplates([...ts].sort((a, b) => Number(b.auto_check) - Number(a.auto_check))))
      .catch(() => setLoadError(true));
  }, []);

  useEffect(() => {
    setStep(selectedId ? "anh" : "chon");
  }, [selectedId]);

  useEffect(() => {
    topRef.current?.scrollIntoView({ block: "start" });
  }, [step]);

  const tpl = templates?.find((t) => t.id === selectedId) ?? null;

  const clearPhotos = () => {
    photos.forEach((p) => URL.revokeObjectURL(p.url));
    setPhotos([]);
    setReport(null);
    setRunError(null);
  };

  const choose = (id: string | null) => {
    clearPhotos();
    router.replace(id ? `${pathname}?mau=${id}` : pathname, { scroll: true });
  };

  const addFiles = async (files: FileList | null) => {
    if (!files || !tpl) return;
    const list = Array.from(files).slice(0, MAX_PHOTOS - photos.length);
    const fresh: Photo[] = list.map((f) => ({
      id: nextId.current++,
      name: f.name,
      url: URL.createObjectURL(f),
      canvas: null,
      quality: null,
      failed: false,
    }));
    setPhotos((ps) => [...ps, ...fresh]);
    setReport(null);
    if (inputRef.current) inputRef.current.value = "";
    for (let i = 0; i < list.length; i++) {
      const id = fresh[i]!.id;
      try {
        const img = await prepareImage(list[i]!);
        const small = downscale(img.canvas);
        const quality = assessQuality(
          small.data, small.width, small.height, Math.min(img.originalWidth, img.originalHeight), tpl.quality,
        );
        setPhotos((ps) => ps.map((p) => (p.id === id ? { ...p, canvas: img.canvas, quality } : p)));
      } catch {
        setPhotos((ps) => ps.map((p) => (p.id === id ? { ...p, failed: true } : p)));
      }
    }
  };

  const removePhoto = (id: number) => {
    setPhotos((ps) => {
      const p = ps.find((x) => x.id === id);
      if (p) URL.revokeObjectURL(p.url);
      return ps.filter((x) => x.id !== id);
    });
    setReport(null);
  };

  const move = (id: number, dir: -1 | 1) => {
    setPhotos((ps) => {
      const i = ps.findIndex((x) => x.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= ps.length) return ps;
      const out = [...ps];
      [out[i], out[j]] = [out[j]!, out[i]!];
      return out;
    });
  };

  const ready = photos.filter((p) => p.canvas && !p.failed);
  const preparing = photos.some((p) => !p.canvas && !p.failed);

  const run = async () => {
    if (!tpl || !templates || ready.length === 0) return;
    setRunError(null);
    setStep("ket_qua");
    setRunning({ index: 0, progress: 0 });
    try {
      const texts = await recognizeMany(
        ready.map((p) => p.canvas!),
        (index, progress) => setRunning({ index, progress }),
      );
      const family = templates.filter(
        (t) => t.auto_check && (t.id === tpl.id || t.procedure_codes.some((c) => tpl.procedure_codes.includes(c))),
      );
      setTexts(texts);
      setReport(buildReport(texts.map((text, i) => ({ text, quality: ready[i]!.quality! })), tpl, family));
    } catch {
      setRunError("Không đọc được ảnh. Kiểm tra kết nối mạng (lần đầu cần tải bộ nhận dạng chữ) rồi thử lại.");
    } finally {
      setRunning(null);
    }
  };

  const stepNo = step === "chon" ? 1 : step === "anh" ? 2 : 3;

  return (
    <div className="grid gap-4" ref={topRef}>
      <Breadcrumb items={[{ label: "Đối chiếu giấy tờ" }]} />
      <div>
        <h1 className="mb-3">Kiểm tra tờ khai trước khi nộp</h1>
        <StepIndicator step={stepNo} total={3} />
      </div>

      {loadError && <Notice tone="stop">Không tải được danh sách mẫu. Kiểm tra kết nối mạng.</Notice>}

      {/* ------------------------------------------------ Bước 1: chọn giấy tờ */}
      {step === "chon" && templates && (
        <section className="panel" aria-labelledby="chon-giay">
          <h2 id="chon-giay" className="panel-head text-lg">
            Ông/Bà cần kiểm tra giấy tờ nào?
          </h2>
          <ul className="grid gap-2 p-3">
            {templates.map((t) => (
              <li key={t.id}>
                <button type="button" className="choice" data-testid={`chon-${t.id}`} onClick={() => choose(t.id)}>
                  <span>
                    <span className="block font-semibold text-brand">{t.name}</span>
                    <span className="block text-base text-ink2">
                      {t.auto_check ? `Mẫu số ${t.form_code}` : "Chưa kiểm tra tự động – có đường dẫn để tự đối chiếu"}
                    </span>
                  </span>
                  <span aria-hidden="true" className="text-xl text-brand">
                    ›
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="src px-4 pb-4">
            Ảnh được xử lý ngay trên điện thoại/máy tính của Ông/Bà, không gửi về máy chủ và không lưu lại.
          </p>
        </section>
      )}

      {/* ------------------------------------------------ Bước 2: thêm ảnh */}
      {step === "anh" && tpl && (
        <section className="panel" aria-labelledby="them-anh">
          <h2 id="them-anh" className="panel-head text-lg">
            {tpl.name}
          </h2>
          {!tpl.auto_check ? (
            <div className="panel-body grid gap-3">
              <Notice tone="warn">{tpl.note_vi}</Notice>
              <PortalLinks tpl={tpl} />
            </div>
          ) : (
            <div className="panel-body grid gap-4">
              <div>
                <p className="mb-2 font-semibold">Chụp đủ các trang, mỗi ảnh một trang (hoặc một mặt giấy):</p>
                <ol className="grid gap-1" data-testid="page-list">
                  {tpl.pages.map((p) => (
                    <li key={p.page} className="flex gap-2">
                      <span className={`tag ${report?.pagesFound.includes(p.page) ? "tag-ok" : "tag-brand"} shrink-0 self-start whitespace-nowrap`}>
                        Trang {p.page}
                      </span>
                      <span>
                        {p.content_vi}
                        {!p.required && <span className="text-ink2"> (không bắt buộc)</span>}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>

              {photos.length > 0 && (
                <ul className="grid grid-cols-2 gap-3" data-testid="photo-list">
                  {photos.map((p, i) => {
                    const bad = p.quality?.filter((q) => !q.ok) ?? [];
                    return (
                      <li key={p.id} className="rounded border border-line p-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.url} alt={`Ảnh ${i + 1}`} className="h-36 w-full bg-page object-contain" />
                        <p className="mt-1 font-semibold">Ảnh {i + 1}</p>
                        <p className="text-sm" role="status">
                          {p.failed ? (
                            <span className="text-stop-ink">Không mở được ảnh này</span>
                          ) : !p.quality ? (
                            "Đang kiểm tra…"
                          ) : bad.length === 0 ? (
                            <span className="text-ok-ink">Ảnh đủ rõ</span>
                          ) : (
                            <span className="text-warn-ink">{bad.map((q) => q.label_vi).join(", ")} chưa đạt</span>
                          )}
                        </p>
                        <div className="mt-2 flex gap-1">
                          <button type="button" className="btn btn-plain min-h-0 flex-1 px-2 py-2 text-base" onClick={() => removePhoto(p.id)}>
                            Xóa
                          </button>
                          {photos.length > 1 && (
                            <button
                              type="button"
                              className="btn btn-plain min-h-0 px-3 py-2 text-base"
                              aria-label={`Đưa ảnh ${i + 1} lên trước`}
                              disabled={i === 0}
                              onClick={() => move(p.id, -1)}
                            >
                              ↑
                            </button>
                          )}
                        </div>
                        {bad.length > 0 && <p className="mt-1 text-sm text-warn-ink">{bad[0]!.advice_vi}</p>}
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className={`btn ${photos.length === 0 ? "btn-primary" : "btn-secondary"} cursor-pointer`}>
                  {photos.length === 0 ? "Chụp hoặc chọn ảnh" : "Thêm ảnh"}
                  <input
                    ref={inputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    data-testid="doc-input"
                    disabled={photos.length >= MAX_PHOTOS}
                    onChange={(e) => void addFiles(e.target.files)}
                  />
                </label>
                {photos.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    data-testid="doc-run"
                    disabled={ready.length === 0 || preparing}
                    onClick={() => void run()}
                  >
                    Kiểm tra {ready.length} ảnh
                  </button>
                )}
              </div>
              {photos.length > 0 && ready.length < tpl.pages.filter((p) => p.required).length && (
                <p className="text-warn-ink">
                  Mẫu này có {tpl.pages.filter((p) => p.required).length} trang cần chụp; Ông/Bà mới thêm {ready.length}{" "}
                  ảnh. Vẫn kiểm tra được, hệ thống sẽ báo trang còn thiếu.
                </p>
              )}
              <p className="src">
                Chụp thẳng, đủ bốn góc tờ giấy, không lóa. Có thể chọn nhiều ảnh một lần. Lần đầu, trình duyệt tải bộ nhận
                dạng chữ tiếng Việt (khoảng 10–20 MB).
              </p>
            </div>
          )}
          <TemplateInfo tpl={tpl} />
          <div className="border-t border-line p-4">
            <button type="button" className="btn btn-plain w-full sm:w-auto" onClick={() => choose(null)}>
              Chọn giấy tờ khác
            </button>
          </div>
        </section>
      )}

      {/* ------------------------------------------------ Bước 3: kết quả */}
      {step === "ket_qua" && tpl && (
        <>
          {running && (
            <section className="panel" aria-live="polite">
              <div className="panel-body">
                <p role="status" className="text-lg">
                  Đang đọc ảnh {running.index + 1}/{ready.length}…{" "}
                  {running.progress > 0 ? `${Math.round(running.progress * 100)}%` : "(đang chuẩn bị bộ nhận dạng)"}
                </p>
                <div className="mt-3 h-2 bg-line" aria-hidden="true">
                  <div
                    className="h-2 bg-brand transition-all"
                    style={{ width: `${((running.index + running.progress) / Math.max(ready.length, 1)) * 100}%` }}
                  />
                </div>
              </div>
            </section>
          )}
          {runError && <Notice tone="stop">{runError}</Notice>}
          {report && <Result tpl={tpl} report={report} />}
          {/* Chế độ gỡ lỗi (?debug=1): văn bản OCR – chỉ hiển thị trên máy người dùng, không gửi đi. */}
          {debug &&
            texts.map((t, i) => (
              <pre key={i} hidden data-testid={`ocr-text-${i}`}>
                {t}
              </pre>
            ))}
          {!running && (
            <div className="grid gap-3 sm:grid-cols-2">
              <button type="button" className="btn btn-primary" onClick={() => setStep("anh")}>
                Sửa ảnh / thêm ảnh
              </button>
              <button type="button" className="btn btn-plain" onClick={() => choose(null)}>
                Kiểm tra giấy tờ khác
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- kết quả ----

function Result({ tpl, report }: { tpl: DocTemplate; report: DocReport }) {
  const fill = report.fill;
  const first = report.images[0]?.match;
  const problems = fill?.results.filter((r) => PROBLEM.includes(r.status)) ?? [];
  const review = fill?.results.filter((r) => REVIEW.includes(r.status)) ?? [];
  const selfCheck = fill?.results.filter((r) => r.status === "tu_kiem_tra") ?? [];
  const passed = fill?.results.filter((r) => r.status === "dat" || r.status === "de_trong") ?? [];
  const notShot = fill?.results.filter((r) => r.status === "chua_chup") ?? [];
  const requiredPages = tpl.pages.filter((p) => p.required).length;
  const label = (r: EntryResult) => entryLabel(tpl.entries, r.entry);

  return (
    <>
      <section className="panel" aria-labelledby="ket-qua" data-testid="doc-result">
        <h2 id="ket-qua" className="panel-head text-lg">
          Kết quả kiểm tra
        </h2>
        <dl>
          <div className="field">
            <dt className="field-label">Mẫu giấy tờ</dt>
            <dd>
              <span
                className={`tag tag-${VERDICT[report.verdict].tone}`}
                data-testid="doc-verdict"
                data-verdict={report.verdict}
                data-found={first ? `${first.foundCount}/${first.fields.length}` : ""}
                data-code={first?.detectedCode ?? ""}
              >
                {VERDICT[report.verdict].label}
              </span>
              <p className="mt-2" data-testid="doc-message">
                {report.message_vi}
              </p>
              {first?.obsoleteSourceRef && <p className="src">Căn cứ: {first.obsoleteSourceRef}.</p>}
            </dd>
          </div>
          <div className="field">
            <dt className="field-label">Số trang</dt>
            <dd data-testid="doc-pages" data-missing={report.missingPages.join(",")}>
              {report.verdict === "mau_khac" || report.verdict === "mau_cu" ? (
                "Chưa xét."
              ) : report.missingPages.length === 0 ? (
                <span className="text-ok-ink">Đủ {requiredPages} trang cần có.</span>
              ) : (
                <span className="text-warn-ink">
                  Thiếu ảnh trang {report.missingPages.join(", ")} (
                  {report.missingPages.map((n) => tpl.pages.find((p) => p.page === n)?.content_vi).join("; ")}).
                </span>
              )}
              {report.duplicatePages.length > 0 && (
                <span className="block text-ink2">Trang {report.duplicatePages.join(", ")} có nhiều hơn một ảnh.</span>
              )}
            </dd>
          </div>
          <div className="field">
            <dt className="field-label">Nội dung đã điền</dt>
            <dd data-testid="fill-summary" data-problems={fill ? fill.problems : ""}>
              {!fill ? (
                report.verdict === "mau_khac" || report.verdict === "mau_cu" ? (
                  "Chưa xét – Ông/Bà cần dùng đúng mẫu trước."
                ) : (
                  "Chưa xét – chưa nhận ra trang nào của mẫu, vui lòng chụp lại."
                )
              ) : problems.length === 0 ? (
                <span className="text-ok-ink">
                  Không phát hiện mục bắt buộc bị bỏ trống hay sai định dạng
                  {review.length > 0 ? `; ${review.length} mục nên xem lại` : ""}.
                </span>
              ) : (
                <span className="font-semibold text-stop-ink">
                  {problems.length} mục cần sửa
                  {review.length > 0 ? `, ${review.length} mục nên xem lại` : ""}.
                </span>
              )}
            </dd>
          </div>
          {report.qualityIssues > 0 && (
            <div className="field">
              <dt className="field-label">Chất lượng ảnh</dt>
              <dd className="text-warn-ink">
                {report.qualityIssues} ảnh chưa đạt chất lượng – kết quả có thể thiếu chính xác, nên chụp lại.
              </dd>
            </div>
          )}
        </dl>
      </section>

      {problems.length > 0 && (
        <EntryList title={`Cần sửa (${problems.length})`} tone="stop" items={problems} label={label} testid="list-problems" />
      )}
      {review.length > 0 && (
        <EntryList title={`Nên xem lại (${review.length})`} tone="warn" items={review} label={label} testid="list-review" />
      )}

      {fill && (selfCheck.length > 0 || tpl.self_check_vi.length > 0) && (
        <section className="panel" aria-labelledby="tu-kiem-tra">
          <h2 id="tu-kiem-tra" className="panel-head text-lg">
            Ông/Bà tự kiểm tra
          </h2>
          <p className="px-4 pt-3 text-ink2">Ô đánh dấu, chữ ký và con dấu không đọc được qua ảnh:</p>
          <ul className="grid gap-2 px-4 py-3">
            {selfCheck.map((r) => (
              <li key={r.entry.id} data-testid={`entry-${r.entry.id}`} data-status={r.status} className="flex gap-2">
                <span aria-hidden="true">☐</span>
                <span>
                  <strong>{label(r)}:</strong> {r.message_vi}
                </span>
              </li>
            ))}
            {tpl.self_check_vi.map((s) => (
              <li key={s} className="flex gap-2">
                <span aria-hidden="true">☐</span>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel">
        {fill && passed.length > 0 && (
          <details className="disclosure first:border-t-0">
            <summary>Các mục đã đạt ({passed.length})</summary>
            <ul className="disclosure-body grid gap-1">
              {passed.map((r) => (
                <li key={r.entry.id} data-testid={`entry-${r.entry.id}`} data-status={r.status}>
                  <span className="text-ok-ink">✓</span> {label(r)}
                  {r.value && r.status === "dat" ? <span className="text-ink2"> – “{r.value}”</span> : null}
                  {r.status === "de_trong" && <span className="text-ink2"> – để trống (không bắt buộc)</span>}
                </li>
              ))}
            </ul>
          </details>
        )}
        {notShot.length > 0 && (
          <details className="disclosure">
            <summary>Chưa kiểm tra vì thiếu ảnh ({notShot.length})</summary>
            <ul className="disclosure-body grid gap-1">
              {notShot.map((r) => (
                <li key={r.entry.id} data-testid={`entry-${r.entry.id}`} data-status={r.status}>
                  {label(r)} – {r.message_vi}
                </li>
              ))}
            </ul>
          </details>
        )}
        <details className="disclosure">
          <summary>Chi tiết từng ảnh ({report.images.length})</summary>
          <div className="disclosure-body grid gap-4">
            {report.images.map((im) => (
              <div key={im.index} data-testid={`img-${im.index}`}>
                <p className="font-semibold">
                  Ảnh {im.index + 1}:{" "}
                  <span className={`tag tag-${VERDICT[im.match.verdict].tone}`}>{VERDICT[im.match.verdict].label}</span>
                  {im.pages.length > 0 && <span className="text-ink2"> – trang {im.pages.join(", ")}</span>}
                </p>
                <p className="text-ink2">{im.match.message_vi}</p>
                {im.match.note_vi && im.match.verdict !== "mau_cu" && <p className="text-warn-ink">{im.match.note_vi}</p>}
                <ul className="mt-1 grid gap-1">
                  {im.quality.map((q) => (
                    <li key={q.id} data-testid={`q-${q.id}`} data-ok={q.ok ? "1" : "0"} data-raw={q.raw}>
                      <span className={`tag ${q.ok ? "tag-ok" : "tag-warn"} mr-2`}>{q.ok ? "Đạt" : "Chưa đạt"}</span>
                      {q.label_vi} <span className="src">({q.value})</span>
                      {!q.ok && <span className="block text-warn-ink">{q.advice_vi}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </details>
      </section>

      <section className="panel" aria-labelledby="doi-chieu-nguon">
        <h2 id="doi-chieu-nguon" className="panel-head text-lg">
          Đối chiếu với nguồn chính thức
        </h2>
        <div className="panel-body grid gap-3">
          <PortalLinks tpl={tpl} />
          <Notice tone="warn" title="Phạm vi kiểm tra">
            Hệ thống chỉ kiểm tra hình thức: đúng mẫu do cơ quan nhà nước ban hành, đủ trang, các mục đã điền và đúng
            định dạng. Hệ thống không xác minh thông tin kê khai đúng sự thật và không xác nhận giấy tờ hợp lệ; việc tiếp
            nhận do cơ quan có thẩm quyền quyết định. Chữ viết tay có thể không đọc được – Ông/Bà tự kiểm tra lại.
          </Notice>
        </div>
      </section>
    </>
  );
}

function EntryList({
  title,
  tone,
  items,
  label,
  testid,
}: {
  title: string;
  tone: "stop" | "warn";
  items: EntryResult[];
  label: (r: EntryResult) => string;
  testid: string;
}) {
  return (
    <section className={`panel border-l-4 ${tone === "stop" ? "border-l-stop" : "border-l-warn"}`} data-testid={testid}>
      <h2 className="panel-head text-lg">{title}</h2>
      <ul>
        {items.map((r) => (
          <li key={r.entry.id} className="border-b border-line px-4 py-3 last:border-b-0" data-testid={`entry-${r.entry.id}`} data-status={r.status}>
            <p className="font-semibold">{label(r)}</p>
            <p className={tone === "stop" ? "text-stop-ink" : "text-warn-ink"}>{r.message_vi}</p>
            {r.value && <p className="src">Đọc được trên ảnh: “{r.value}”</p>}
            {r.entry.hint_vi && <p className="src">Cách điền: {r.entry.hint_vi}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function PortalLinks({ tpl }: { tpl: DocTemplate }) {
  return (
    <div className="grid gap-2" data-testid="portal-links">
      {tpl.portal_links.map((l) => (
        <p key={l.code}>
          <a href={l.url} target="_blank" rel="noreferrer">
            Thủ tục {l.code} – {l.name}
          </a>
          <span className="src block">
            Cổng Dịch vụ công Chính phủ (vpcp.dichvucong.gov.vn)
            {l.needs_verification ? " – đường dẫn đang chờ nhóm xác minh" : ""}.
          </span>
        </p>
      ))}
      {tpl.portal_links.length === 0 && (
        <p className="text-ink2">Giấy tờ này không gắn với thủ tục hành chính nào trên Cổng Dịch vụ công.</p>
      )}
      <p>
        Văn bản ban hành mẫu:{" "}
        {tpl.source.url ? (
          <a href={tpl.source.url} target="_blank" rel="noreferrer">
            {tpl.source.ref}
          </a>
        ) : (
          tpl.source.ref
        )}
        <span className="src block">
          Áp dụng từ ngày {viDate(tpl.effective_date)}; nhóm đối chiếu ngày {viDate(tpl.source.checked_date)}
          {tpl.source.needs_verification ? " – đang chờ xác minh thêm" : ""}.
        </span>
      </p>
    </div>
  );
}

function TemplateInfo({ tpl }: { tpl: DocTemplate }) {
  if (!tpl.auto_check) return null;
  return (
    <details className="disclosure">
      <summary>Xem mẫu chuẩn và cách điền</summary>
      <div className="disclosure-body grid gap-3">
        <p>{tpl.when_used_vi}</p>
        {tpl.note_vi && <p className="text-ink2">{tpl.note_vi}</p>}
        <div className="grid grid-cols-2 gap-3">
          {tpl.pages.map((p) => (
            <a key={p.page} href={p.image} target="_blank" rel="noreferrer" className="no-underline">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.image} alt={`Mẫu số ${tpl.form_code}, trang ${p.page}`} className="w-full border border-line" />
              <span className="src block text-center">Trang {p.page}</span>
            </a>
          ))}
        </div>
        {tpl.fill_notes_vi.length > 0 && (
          <div>
            <p className="font-semibold">Ghi chú cách điền (in trên mẫu)</p>
            <ul className="list-disc pl-5">
              {tpl.fill_notes_vi.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        )}
        <PortalLinks tpl={tpl} />
      </div>
    </details>
  );
}

export default function DoiChieuPage() {
  return (
    <Suspense fallback={<p className="py-10 text-center">Đang tải…</p>}>
      <Checker />
    </Suspense>
  );
}
