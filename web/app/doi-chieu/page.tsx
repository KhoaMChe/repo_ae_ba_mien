"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Breadcrumb, Notice } from "@/components/ui";
import { viDate } from "@/lib/api";
import { assessQuality, matchTemplate, type DocTemplate, type MatchResult, type QualityCheck } from "@/lib/docCheck";
import { downscale, prepareImage, recognize } from "@/lib/ocr";

type Phase = "idle" | "reading" | "ocr" | "done" | "error";

const VERDICT: Record<MatchResult["verdict"], { label: string; tone: "ok" | "stop" | "warn" }> = {
  khop_mau: { label: "Đúng mẫu", tone: "ok" },
  mau_khac: { label: "Không đúng mẫu", tone: "stop" },
  mau_cu: { label: "Mẫu cũ, đã hết hiệu lực", tone: "stop" },
  doc_thieu: { label: "Chưa đọc đủ – nên chụp lại", tone: "warn" },
  khong_nhan_ra: { label: "Không nhận ra mẫu", tone: "warn" },
};

function Checker() {
  const params = useSearchParams();
  const [templates, setTemplates] = useState<DocTemplate[] | null>(null);
  const [selected, setSelected] = useState<string>(params.get("mau") ?? "");
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [preview, setPreview] = useState<string | null>(null);
  const [quality, setQuality] = useState<QualityCheck[] | null>(null);
  const [result, setResult] = useState<MatchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/backend/templates")
      .then((r) => r.json() as Promise<DocTemplate[]>)
      .then((ts) => {
        setTemplates(ts);
        if (!params.get("mau") && ts[0]) setSelected(ts[0].id);
      })
      .catch(() => setError("Không tải được danh sách mẫu. Kiểm tra kết nối mạng."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const tpl = templates?.find((t) => t.id === selected) ?? null;

  const reset = () => {
    setPhase("idle");
    setQuality(null);
    setResult(null);
    setError(null);
    setProgress(0);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const onFile = async (file: File) => {
    if (!tpl || !templates) return;
    reset();
    setPreview(URL.createObjectURL(file));
    setPhase("reading");
    try {
      const img = await prepareImage(file);
      const small = downscale(img.canvas);
      setQuality(
        assessQuality(small.data, small.width, small.height, Math.min(img.originalWidth, img.originalHeight), tpl.quality),
      );
      setPhase("ocr");
      const text = await recognize(img.canvas, setProgress);
      const family = templates.filter((t) => t.procedure_codes.some((c) => tpl.procedure_codes.includes(c)));
      setResult(matchTemplate(text, tpl, family));
      setPhase("done");
    } catch {
      setError("Không xử lý được ảnh này. Vui lòng chọn ảnh khác (JPG hoặc PNG).");
      setPhase("error");
    }
  };

  return (
    <div className="grid gap-5">
      <Breadcrumb items={[{ label: "Đối chiếu giấy tờ" }]} />

      <section className="panel">
        <h1 className="panel-head text-lg">Đối chiếu giấy tờ với mẫu chính thức</h1>
        <div className="panel-body grid gap-3">
          <p>
            Chụp tờ khai Ông/Bà đã chuẩn bị. Hệ thống so với mẫu do cơ quan nhà nước ban hành để kiểm tra: đúng mẫu
            và đúng phiên bản hiện hành chưa, ảnh có đọc rõ đủ các mục không.
          </p>
          <Notice tone="brand" title="Ảnh không rời khỏi thiết bị">
            Ảnh được xử lý ngay trên trình duyệt của Ông/Bà, không gửi về máy chủ và không lưu lại. Lần đầu sử dụng,
            trình duyệt cần tải bộ nhận dạng chữ tiếng Việt (khoảng 10–20 MB).
          </Notice>
          {templates && templates.length > 0 && (
            <div>
              <label htmlFor="mau" className="mb-1 block font-semibold">
                Giấy tờ cần đối chiếu
              </label>
              <select
                id="mau"
                value={selected}
                onChange={(e) => {
                  setSelected(e.target.value);
                  reset();
                }}
                className="min-h-tap w-full rounded border border-ink2 bg-white px-3 text-lg"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    Mẫu số {t.form_code} – {t.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </section>

      {error && phase !== "error" && <Notice tone="stop">{error}</Notice>}

      {tpl && (
        <section className="panel" aria-labelledby="mau-chuan">
          <h2 id="mau-chuan" className="panel-head text-lg">
            Mẫu chuẩn: Mẫu số {tpl.form_code}
          </h2>
          <dl>
            <div className="field">
              <dt className="field-label">Tên mẫu</dt>
              <dd>{tpl.title}</dd>
            </div>
            <div className="field">
              <dt className="field-label">Trường hợp sử dụng</dt>
              <dd>{tpl.when_used_vi}</dd>
            </div>
            <div className="field">
              <dt className="field-label">Căn cứ ban hành</dt>
              <dd>
                {tpl.source.url ? (
                  <a href={tpl.source.url} target="_blank" rel="noreferrer">
                    {tpl.source.ref}
                  </a>
                ) : (
                  tpl.source.ref
                )}
                <span className="src block">
                  Áp dụng từ ngày {viDate(tpl.effective_date)}; nhóm đối chiếu văn bản gốc ngày{" "}
                  {viDate(tpl.source.checked_date)}.
                </span>
              </dd>
            </div>
            <div className="field">
              <dt className="field-label">Trang mẫu</dt>
              <dd className="grid grid-cols-2 gap-3">
                {tpl.pages.map((p) => (
                  <a key={p.page} href={p.image} target="_blank" rel="noreferrer" className="no-underline">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.image}
                      alt={`Mẫu số ${tpl.form_code}, trang ${p.page}`}
                      className="w-full border border-line"
                    />
                    <span className="src block text-center">Trang {p.page} – bấm để xem lớn</span>
                  </a>
                ))}
              </dd>
            </div>
            {tpl.fill_notes_vi.length > 0 && (
              <div className="field">
                <dt className="field-label">Ghi chú cách điền (in trên mẫu)</dt>
                <dd>
                  <ul className="list-disc pl-5">
                    {tpl.fill_notes_vi.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                </dd>
              </div>
            )}
          </dl>
        </section>
      )}

      {tpl && (
        <section className="panel" aria-labelledby="chup">
          <h2 id="chup" className="panel-head text-lg">
            Ảnh cần đối chiếu
          </h2>
          <div className="panel-body grid gap-3">
            <p className="text-ink2">
              Chụp thẳng, đủ bốn góc tờ giấy, không lóa, mỗi lần một trang. Có thể chọn ảnh có sẵn trong máy.
            </p>
            <label className="btn btn-primary cursor-pointer">
              Chọn hoặc chụp ảnh
              <input
                ref={inputRef}
                type="file"
                accept="image/*"
                className="sr-only"
                data-testid="doc-input"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void onFile(f);
                }}
              />
            </label>
            {preview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Ảnh Ông/Bà vừa chọn" className="max-h-96 w-auto self-start border border-line" />
            )}
            {phase === "reading" && <p role="status">Đang kiểm tra chất lượng ảnh…</p>}
            {phase === "ocr" && (
              <p role="status">
                Đang đọc chữ trên ảnh… {progress > 0 ? `${Math.round(progress * 100)}%` : "(đang tải bộ nhận dạng)"}
              </p>
            )}
            {phase === "error" && error && <Notice tone="stop">{error}</Notice>}
          </div>
        </section>
      )}

      {(quality || result) && tpl && (
        <section className="panel" aria-labelledby="ket-qua" data-testid="doc-result">
          <h2 id="ket-qua" className="panel-head text-lg">
            Kết quả đối chiếu
          </h2>
          <dl>
            {result && (
              <div className="field">
                <dt className="field-label">Đối chiếu mẫu</dt>
                <dd>
                  <span
                    className={`tag tag-${VERDICT[result.verdict].tone}`}
                    data-testid="doc-verdict"
                    data-verdict={result.verdict}
                    data-found={`${result.foundCount}/${result.fields.length}`}
                    data-code={result.detectedCode ?? ""}
                  >
                    {VERDICT[result.verdict].label}
                  </span>
                  <p className="mt-2" data-testid="doc-message">
                    {result.message_vi}
                  </p>
                  {result.note_vi && result.verdict !== "mau_cu" && (
                    <p className="mt-1 text-warn-ink">{result.note_vi}</p>
                  )}
                  {result.obsoleteSourceRef && <p className="src">Căn cứ: {result.obsoleteSourceRef}.</p>}
                  {result.detectedCode && (
                    <p className="src">Ký hiệu mẫu đọc được trên ảnh: “Mẫu số {result.detectedCode}”.</p>
                  )}
                </dd>
              </div>
            )}
            {quality && (
              <div className="field">
                <dt className="field-label">Chất lượng ảnh</dt>
                <dd>
                  <ul className="grid gap-2">
                    {quality.map((q) => (
                      <li key={q.id} data-testid={`q-${q.id}`} data-ok={q.ok ? "1" : "0"} data-raw={q.raw}>
                        <span className={`tag ${q.ok ? "tag-ok" : "tag-warn"} mr-2`}>{q.ok ? "Đạt" : "Chưa đạt"}</span>
                        {q.label_vi} <span className="src">({q.value})</span>
                        {!q.ok && <span className="block text-warn-ink">{q.advice_vi}</span>}
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            )}
            {result && result.page !== null && result.fields.length > 0 && (
              <div className="field">
                <dt className="field-label">
                  Các mục in sẵn (trang {result.page}): {result.foundCount}/{result.fields.length}
                </dt>
                <dd>
                  <ul className="grid gap-1">
                    {result.fields.map((f, i) => (
                      <li key={`${f.field.label}-${i}`} className={f.found ? "" : "text-warn-ink"}>
                        {f.found ? "Đọc được" : "Chưa đọc được"}: {f.field.item ? `${f.field.item}. ` : ""}
                        {f.field.label}
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            )}
          </dl>
          <div className="panel-body border-t border-line">
            <Notice tone="warn" title="Phạm vi đối chiếu">
              Hệ thống chỉ so hình thức với mẫu do cơ quan nhà nước ban hành. Hệ thống không đọc, không kiểm tra nội
              dung Ông/Bà kê khai và không xác nhận giấy tờ hợp lệ; việc tiếp nhận do cơ quan có thẩm quyền quyết định.
            </Notice>
            <button type="button" className="btn btn-plain mt-3" onClick={reset}>
              Đối chiếu ảnh khác
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

export default function DoiChieuPage() {
  return (
    <Suspense fallback={<p className="py-10 text-center">Đang tải…</p>}>
      <Checker />
    </Suspense>
  );
}
