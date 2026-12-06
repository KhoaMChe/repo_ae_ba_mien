"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Breadcrumb, Notice, ShareButton, SourceLine, SpeakButton, StepIndicator } from "@/components/ui";
import { vnd } from "@/lib/api";
import { overviewText, procedureText, shortName } from "@/lib/planText";
import type { Plan, ProcedureOutcome } from "@/lib/types";

const STATUS: Record<ProcedureOutcome["status"], { label: string; cls: string }> = {
  required: { label: "Cần thực hiện", cls: "tag-brand" },
  skipped: { label: "Không cần thực hiện", cls: "tag-ok" },
  blocked: { label: "Không thực hiện được", cls: "tag-stop" },
};

const ONLINE: Record<string, string> = {
  truc_tiep: "Trực tiếp",
  mot_phan: "Trực tuyến một phần",
  toan_trinh: "Trực tuyến toàn trình",
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="field">
      <dt className="field-label">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function Overview({ plan }: { plan: Plan }) {
  const all = [...plan.procedures_required, ...plan.procedures_skipped, ...plan.procedures_blocked];
  return (
    <section className="panel">
      <h1 className="panel-head text-lg">Kết quả tra cứu</h1>
      <div className="panel-body grid gap-4">
        <p>
          Nhu cầu: <strong>{plan.purpose_name}</strong>
        </p>
        <div>
          <table className="tbl tbl-stack">
            <caption className="sr-only">Danh sách thủ tục liên quan</caption>
            <thead>
              <tr>
                <th scope="col" className="w-12">STT</th>
                <th scope="col">Thủ tục</th>
                <th scope="col" className="w-48">Kết luận</th>
              </tr>
            </thead>
            <tbody>
              {all.map((p, i) => (
                <tr key={p.code}>
                  <td className="col-stt text-center">{i + 1}</td>
                  <td data-label="Thủ tục">
                    <span className="block font-semibold">{shortName(p)}</span>
                    <span className="block text-sm text-ink2">
                      {p.official_name}
                      {p.official_code ? ` – mã ${p.official_code}` : " – mã thủ tục đang xác minh"}
                    </span>
                    {p.status !== "required" && <span className="mt-1 block">{p.reason_vi}</span>}
                    {p.status !== "required" && <SourceLine source={p.source} />}
                  </td>
                  <td data-label="Kết luận">
                    <span className={`tag ${STATUS[p.status].cls}`}>{STATUS[p.status].label}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-lg">
          Tổng phí, lệ phí dự kiến: <strong>{vnd(plan.fees_estimate.total_vnd)}</strong>
          {plan.fees_estimate.has_unknown && " (chưa gồm khoản chưa xác định mức thu)"}
        </p>
        <p className="src -mt-3">{plan.fees_estimate.assumptions_vi}</p>
      </div>
    </section>
  );
}

type TemplateLink = { id: string; form_code: string; applies_to_docs: string[] };

function ProcedureSection({
  plan,
  p,
  index,
  templates,
}: {
  plan: Plan;
  p: ProcedureOutcome;
  index: number;
  templates: TemplateLink[];
}) {
  const docs = plan.checklist.filter((c) => c.procedure_code === p.code);
  const steps = plan.counter_steps.filter((s) => s.procedure_code === p.code);
  const fees = plan.fees_estimate.items.filter((f) => f.procedure_code === p.code);
  const notes = plan.notes.filter((n) => n.procedure_code === p.code);
  const skippedDocs = plan.docs_not_required.filter((d) => d.procedure_code === p.code);
  const photo = docs.find((d) => d.photo_guide)?.photo_guide ?? null;
  const pageUrl = p.qr_url ?? p.source_url;
  const noVneid = plan.slots_used["has_vneid_level2"] === "no";

  return (
    <section className="panel">
      <h1 className="panel-head text-lg">
        Thủ tục {index}: {shortName(p)}
      </h1>
      <dl>
        <Field label="Tên thủ tục">{p.official_name}</Field>
        <Field label="Mã thủ tục">{p.official_code ?? "Đang xác minh"}</Field>
        <Field label="Lý do cần thực hiện">
          {p.reason_vi}
          <SourceLine source={p.source} />
        </Field>
        <Field label="Cách thức thực hiện">
          {ONLINE[p.online_mode] ?? p.online_mode}
          {p.data_conflict && (
            <span className="src block">
              Thông tin trên Cổng Dịch vụ công chưa thống nhất: trang thủ tục ghi “Trực tiếp”, trang dịch vụ của
              phường ghi “Trực tuyến một phần”.
            </span>
          )}
        </Field>
        <Field label="Thành phần hồ sơ">
          <div>
            <table className="tbl tbl-stack">
              <thead>
                <tr>
                  <th scope="col" className="w-12">STT</th>
                  <th scope="col">Tên giấy tờ</th>
                  <th scope="col" className="w-44">Hình thức</th>
                </tr>
              </thead>
              <tbody>
                {docs.map((d, i) => (
                  <tr key={d.doc_id}>
                    <td className="col-stt text-center">{i + 1}</td>
                    <td data-label="Tên giấy tờ">
                      {d.name}
                      {d.vneid_replaceable && (
                        <span className="src block">Có thể xuất trình thông tin trên ứng dụng VNeID.</span>
                      )}
                      {d.note_vi && <span className="src block">{d.note_vi}</span>}
                      {templates
                        .filter((t) => t.applies_to_docs.includes(d.doc_id))
                        .map((t) => (
                          <Link key={t.id} href={`/doi-chieu?mau=${t.id}`} className="no-print block">
                            Xem Mẫu số {t.form_code} và đối chiếu ảnh tờ khai
                          </Link>
                        ))}
                      <SourceLine source={d.source} />
                    </td>
                    <td data-label="Hình thức">{d.original_or_copy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {skippedDocs.length > 0 && (
            <div className="mt-3">
              <Notice tone="ok" title="Giấy tờ không cần chuẩn bị">
                <ul className="list-disc pl-5">
                  {skippedDocs.map((d) => (
                    <li key={d.doc_id}>
                      {d.name}: {d.reason_vi}
                    </li>
                  ))}
                </ul>
              </Notice>
            </div>
          )}
        </Field>
        <Field label="Chuẩn bị trước khi đến">
          <ul className="list-disc pl-5">
            {noVneid ? (
              <li>Chưa có tài khoản VNeID mức 2: có thể đăng ký tại Công an cấp xã; khi đến nơi, đề nghị cán bộ hướng dẫn nộp hồ sơ giấy.</li>
            ) : (
              <li>Kiểm tra đăng nhập được ứng dụng VNeID trên điện thoại.</li>
            )}
            {photo && <li>Chụp sẵn ảnh giấy tờ theo hướng dẫn tại mục “Yêu cầu ảnh chụp”.</li>}
          </ul>
          {pageUrl && (
            <a className="btn btn-secondary no-print mt-3" href={pageUrl} target="_blank" rel="noreferrer">
              {p.qr_url ? "Mở trang nộp hồ sơ" : "Xem thủ tục trên Cổng Dịch vụ công"}
            </a>
          )}
        </Field>
        <Field label="Trình tự thực hiện tại nơi tiếp nhận">
          <ol className="grid gap-3">
            {steps.map((s, i) => (
              <li key={`${s.order}-${i}`} className="flex gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-brand font-bold text-white">
                  {i + 1}
                </span>
                <div>
                  <p>{s.text_vi}</p>
                  <SourceLine source={s.source} />
                </div>
              </li>
            ))}
          </ol>
        </Field>
        {photo && (
          <Field label="Yêu cầu ảnh chụp">
            <ul className="mb-3 list-disc pl-5">
              {photo.tips_vi.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <div className="grid max-w-md grid-cols-2 gap-3">
              {photo.sample_good && (
                <figure className="border border-ok p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.sample_good} alt="Ảnh minh họa chụp đúng: đủ bốn góc, không lóa" className="w-full" />
                  <figcaption className="mt-1 text-center text-sm font-semibold text-ok-ink">Đạt yêu cầu</figcaption>
                </figure>
              )}
              {photo.sample_bad && (
                <figure className="border border-stop p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.sample_bad} alt="Ảnh minh họa chụp sai: mất góc, bị lóa, che chữ" className="w-full" />
                  <figcaption className="mt-1 text-center text-sm font-semibold text-stop-ink">Không đạt</figcaption>
                </figure>
              )}
            </div>
            <p className="src mt-1">Ảnh minh họa giả lập, không phải giấy tờ thật.</p>
          </Field>
        )}
        <Field label="Thời hạn giải quyết">{p.processing_time}</Field>
        <Field label="Phí, lệ phí">
          {fees.map((f) => (
            <div key={f.fee_id} className="mb-2 last:mb-0">
              <p>
                {f.label_vi}. Dự kiến: <strong>{f.amount_vnd === null ? "chưa xác định" : vnd(f.amount_vnd)}</strong>{" "}
                ({f.basis_vi}).
              </p>
              <SourceLine source={f.source} />
            </div>
          ))}
        </Field>
        {notes.length > 0 && (
          <Field label="Lưu ý">
            <ul className="grid gap-2">
              {notes.map((n) => (
                <li key={n.id}>
                  {n.text_vi}
                  <SourceLine source={n.source} />
                </li>
              ))}
            </ul>
          </Field>
        )}
        <Field label="Căn cứ pháp lý">
          <ul className="list-disc pl-5">
            {p.legal_basis.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          <p className="src mt-1">
            Phiên bản dữ liệu thủ tục {p.version}
            {p.source_url && (
              <>
                {" – "}
                <a href={p.source_url} target="_blank" rel="noreferrer">
                  trang thủ tục gốc
                </a>
              </>
            )}
            .
          </p>
        </Field>
      </dl>
    </section>
  );
}

function Extras({ plan }: { plan: Plan }) {
  const general = plan.notes.filter((n) => n.procedure_code === null);
  return (
    <section className="panel">
      <h1 className="panel-head text-lg">Giấy tờ khác cần chuẩn bị</h1>
      {general.length > 0 && (
        <div className="panel-body grid gap-2">
          {general.map((n) => (
            <Notice key={n.id} tone="warn">
              {n.text_vi}
              <SourceLine source={n.source} />
            </Notice>
          ))}
        </div>
      )}
      {plan.prep_items.length > 0 && (
        <dl>
          {plan.prep_items.map((it) => (
            <Field key={it.id} label={it.name}>
              {it.note_vi}
              <SourceLine source={it.source} />
            </Field>
          ))}
        </dl>
      )}
    </section>
  );
}

export function PlanView({ plan, planId }: { plan: Plan; planId: string }) {
  const [templates, setTemplates] = useState<TemplateLink[]>([]);
  useEffect(() => {
    fetch("/backend/templates")
      .then((r) => (r.ok ? (r.json() as Promise<TemplateLink[]>) : []))
      .then(setTemplates)
      .catch(() => setTemplates([]));
  }, []);
  const screens: { key: string; render: () => React.ReactNode; speak: string }[] = [
    { key: "overview", render: () => <Overview plan={plan} />, speak: overviewText(plan) },
    ...plan.procedures_required.map((p, i) => ({
      key: p.code,
      render: () => <ProcedureSection plan={plan} p={p} index={i + 1} templates={templates} />,
      speak: procedureText(plan, p),
    })),
  ];
  if (plan.prep_items.length || plan.notes.some((n) => n.procedure_code === null)) {
    screens.push({
      key: "extras",
      render: () => <Extras plan={plan} />,
      speak: plan.prep_items.map((i) => `${i.name}. ${i.note_vi}`).join(" "),
    });
  }
  const [idx, setIdx] = useState(0);
  const screen = screens[idx] ?? screens[0]!;
  const go = (n: number) => {
    setIdx(n);
    window.scrollTo({ top: 0 });
  };
  return (
    <div>
      <Breadcrumb items={[{ label: "Tra cứu theo nhu cầu", href: "/tro-ly" }, { label: "Kết quả" }]} />
      <StepIndicator step={idx + 1} total={screens.length} label="Phần" />
      {screen.render()}

      <div className="no-print mt-4 grid grid-cols-2 gap-3">
        <button type="button" className="btn btn-plain" onClick={() => go(Math.max(0, idx - 1))} disabled={idx === 0}>
          Trước
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => go(Math.min(screens.length - 1, idx + 1))}
          disabled={idx === screens.length - 1}
        >
          Tiếp theo
        </button>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <SpeakButton text={screen.speak} />
        <Link className="btn btn-secondary no-print" href={`/print/${planId}`}>
          In phiếu hướng dẫn
        </Link>
        <ShareButton planId={planId} />
      </div>

      <div className="mt-5">
        <Notice tone="warn" title="Lưu ý">
          {plan.disclaimer}
        </Notice>
      </div>
      <p className="src mt-2">Phiên bản dữ liệu: {plan.data_version}</p>
    </div>
  );
}
